/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @react-pdf/renderer en exceljs zijn Node-bibliotheken; die mogen niet mee
  // in de browserbundel gerold worden.
  serverExternalPackages: ["@react-pdf/renderer", "exceljs"],
  // Laadpalen stond vroeger in de root; oude bladwijzers en links in mails
  // komen zo nog op de juiste pagina. /laadpalen zelf was Laadpunten en is nu
  // het overzicht van de module: dat is ook een goede plek om te landen.
  async redirects() {
    return [
      // De twee chats van Gezin staan sinds de stroom samen op /gezin; oude bladwijzers en meldingen komen daar uit.
      { source: "/gezin/chat", destination: "/gezin", permanent: false },
      { source: "/gezin/gezinschat", destination: "/gezin", permanent: false },
      // Vandaag en De week zijn samen de planning geworden.
      { source: "/gezin/vandaag", destination: "/gezin/planning", permanent: false },
      { source: "/gezin/week", destination: "/gezin/planning", permanent: false },
      ...["rapporten", "vennootschappen", "tarieven", "instellingen"].flatMap((deel) => [
        { source: `/${deel}`, destination: `/laadpalen/${deel}`, permanent: false },
        { source: `/${deel}/:rest*`, destination: `/laadpalen/${deel}/:rest*`, permanent: false },
      ]),
    ];
  },
};

export default nextConfig;
