/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // ADR-013: la lista de clientes del CRM se fusionó con la del tracker.
  async redirects() {
    return [
      { source: "/panel/crm/clientes", destination: "/panel/clientes", permanent: false },
      { source: "/panel/crm/clientes/:clientId", destination: "/panel/clientes/:clientId", permanent: false },
    ];
  },
};

export default nextConfig;
