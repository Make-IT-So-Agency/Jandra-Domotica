import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { leesGeheim } from "../kluis";
import { KLUIS_CLAUDE } from "../kluisregels";
import { AiFout, type Antwoord, type Bericht, type Dienst, type Inspanning, type Opdracht } from "./soorten";

/**
 * De adapter voor Claude, met de officiële SDK. De sleutel komt uit de kluis
 * (ingegeven op de pagina AI-dienst, versleuteld in de databank), en anders
 * uit ANTHROPIC_API_KEY, een geheim bij Vercel. Wat in de app staat, wint.
 *
 * Wat hier bewust zo is:
 * - geen `thinking`-instelling: de huidige modellen denken altijd na, en hoe
 *   grondig regelt `output_config.effort`;
 * - voor Opus en Sonnet staat de uitwijk van de dienst zelf aan (`fallbacks`):
 *   weigert de beveiliging van het model een vraag, dan beantwoordt een ander
 *   model van Anthropic ze. Haiku kent dat niet.
 */

const MET_UITWIJK = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);
const STANDAARD_MAX_TOKENS = 16_000;

let client: { sleutel: string; verbinding: Anthropic } | null = null;

async function sleutel(): Promise<string> {
  return (await leesGeheim(KLUIS_CLAUDE)) ?? (process.env.ANTHROPIC_API_KEY ?? "").trim();
}

async function verbinding(): Promise<Anthropic> {
  const nu = await sleutel();
  // Twee minuten per poging: langer wacht geen enkel scherm van de hub. Een andere sleutel is een nieuwe verbinding.
  if (!client || client.sleutel !== nu) client = { sleutel: nu, verbinding: new Anthropic({ apiKey: nu, timeout: 120_000, maxRetries: 2 }) };
  return client.verbinding;
}

function naarClaude(berichten: Bericht[]): Anthropic.Beta.BetaMessageParam[] {
  return berichten.map((bericht) => ({
    role: bericht.rol === "hub" ? ("assistant" as const) : ("user" as const),
    content: bericht.delen.map((deel) =>
      deel.soort === "tekst"
        ? { type: "text" as const, text: deel.tekst }
        : deel.soort === "document"
          ? { type: "document" as const, source: { type: "base64" as const, media_type: deel.mediatype, data: deel.base64 } }
          : { type: "image" as const, source: { type: "base64" as const, media_type: deel.mediatype, data: deel.base64 } },
    ),
  }));
}

/** Van een fout van de SDK naar een fout die de schermen begrijpen. Nooit met de inhoud van de vraag erin. */
function vertaal(fout: unknown): AiFout {
  if (fout instanceof AiFout) return fout;
  if (fout instanceof Anthropic.AuthenticationError || fout instanceof Anthropic.PermissionDeniedError) {
    return new AiFout("sleutel_geweigerd", "De AI-dienst weigert de sleutel. Kijk na of hij klopt en nog geldig is.");
  }
  if (fout instanceof Anthropic.RateLimitError) {
    return new AiFout("te_druk", "De AI-dienst krijgt te veel vragen tegelijk, of het tegoed is op. Probeer het straks opnieuw.");
  }
  if (fout instanceof Anthropic.APIConnectionError) {
    return new AiFout("dienst", "De AI-dienst antwoordde niet op tijd of was niet bereikbaar.");
  }
  if (fout instanceof Anthropic.APIError) {
    if (typeof fout.status === "number" && fout.status >= 500) {
      return new AiFout("dienst", `De AI-dienst heeft zelf een storing (${fout.status}).`);
    }
    return new AiFout("dienst", `De AI-dienst wees de vraag af (${fout.status ?? "zonder code"}).`);
  }
  return new AiFout("onbekend", "Er ging iets mis bij de AI-dienst.");
}

export const claude: Dienst = {
  id: "claude",

  async heeftSleutel() {
    return (await sleutel()) !== "";
  },

  async vraag(opdracht: Opdracht, model: string, inspanning: Inspanning): Promise<Antwoord> {
    let bericht: Anthropic.Beta.BetaMessage;
    try {
      bericht = await (await verbinding()).beta.messages.create({
        model,
        max_tokens: opdracht.maxTokens ?? STANDAARD_MAX_TOKENS,
        ...(opdracht.systeem ? { system: opdracht.systeem } : {}),
        messages: naarClaude(opdracht.berichten),
        output_config: { effort: inspanning, ...(opdracht.vorm ? { format: { type: "json_schema" as const, schema: opdracht.vorm } } : {}) },
        ...(MET_UITWIJK.has(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      });
    } catch (fout) {
      if (!(fout instanceof Anthropic.APIError)) console.error("Onverwachte fout bij Claude:", fout instanceof Error ? fout.message : fout);
      else console.error(`Claude gaf een fout: ${fout.status ?? "?"} ${fout.name}`);
      throw vertaal(fout);
    }

    const gebruik = bericht.usage;
    const verbruik = {
      model: bericht.model,
      tokensIn: (gebruik.input_tokens ?? 0) + (gebruik.cache_creation_input_tokens ?? 0) + (gebruik.cache_read_input_tokens ?? 0),
      tokensUit: gebruik.output_tokens ?? 0,
    };
    const tekst = bericht.content
      .filter((blok): blok is Anthropic.Beta.BetaTextBlock => blok.type === "text")
      .map((blok) => blok.text)
      .join("")
      .trim();

    if (bericht.stop_reason === "refusal") {
      throw new AiFout("geweigerd", "Het model wou deze vraag niet beantwoorden.", verbruik);
    }
    if (bericht.stop_reason === "max_tokens" || bericht.stop_reason === "model_context_window_exceeded") {
      throw new AiFout("afgebroken", "Het antwoord was te lang en is afgebroken.", verbruik);
    }
    if (!tekst) throw new AiFout("dienst", "De AI-dienst gaf een leeg antwoord.", verbruik);
    return { tekst, ...verbruik };
  },
};
