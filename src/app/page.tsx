import LegacyApp from "../components/legacy-app";

// A UI existente é reaproveitada nesta primeira etapa da migração. As URLs
// continuam compatíveis e o próximo passo pode extrair cada tela para uma rota.
export default function Page() {
  return <LegacyApp />;
}
