/**
 * De kolom waarin elke pagina staat. min-w-0 hoort erbij zodra er een brede
 * tabel in staat: zonder dat scrolt de hele pagina zijwaarts in plaats van
 * enkel de tabel. De 3D-pagina mag de volle breedte nemen, en het gesprek
 * vult het scherm tot onderaan.
 */
export const OMHULSEL =
  "mx-auto min-w-0 max-w-[1200px] pr-[max(16px,env(safe-area-inset-right))] pb-20 pl-[max(16px,env(safe-area-inset-left))] max-[680px]:pb-12 has-[.drie-pagina]:max-w-none breed:has-[.stroom]:pb-0";
