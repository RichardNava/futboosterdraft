/**
 * Pie de la portada y de los textos legales (spec 017, lista de seguridad y cumplimiento): enlaces a los textos, a las
 * licencias y el aviso de contenido generado con inteligencia artificial.
 */
export function PieLegal() {
  return (
    <footer className="pie-legal nota">
      <nav aria-label="Textos legales">
        <a href="/privacidad">Privacidad</a>
        <a href="/terminos">Términos</a>
        <a href="/reembolsos">Reembolsos</a>
        <a href="/aviso-legal">Aviso legal</a>
        <a href="/licencias.txt">Licencias</a>
      </nav>
      <p>Retratos e ilustraciones generados con IA.</p>
    </footer>
  );
}
