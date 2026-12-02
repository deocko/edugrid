import { useIdioma } from '../lib/idioma'
import { DocumentoLegal, type Seccion } from './legal/DocumentoLegal'

// Aviso de privacidad de la PLATAFORMA (LFPDPPP), distinto del aviso de cada escuela (/privacidad).
// BORRADOR pendiente de revisión legal (Mensaje 23). Al cambiarlo, sube TERMINOS_VERSION.
const SECCIONES: Seccion[] = [
  {
    titulo: 'Responsable',
    cuerpo: (
      <p>[RAZÓN SOCIAL] («EDUGRID»), con domicilio en [DOMICILIO], es responsable del tratamiento de los datos personales que se describen en este aviso, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP) y su normativa.</p>
    ),
  },
  {
    titulo: 'A quién aplica este aviso',
    cuerpo: (
      <>
        <p>Aplica a las personas que registran una escuela, a quienes aceptan una invitación y crean su cuenta, y a quienes visitan las pantallas públicas de EDUGRID.</p>
        <p>Los datos de alumnos, familias y personal que cada escuela captura en la plataforma son responsabilidad de esa escuela, que debe dar a conocer su propio aviso de privacidad. Sobre esos datos EDUGRID actúa como encargado, por cuenta y según las instrucciones de la escuela.</p>
      </>
    ),
  },
  {
    titulo: 'Datos que recabamos',
    cuerpo: (
      <ul>
        <li>Identificación y contacto: nombre, correo electrónico y, en su caso, teléfono y cargo de quien registra la escuela o acepta una invitación.</li>
        <li>Datos de la escuela: nombre, niveles que atiende, correo de contacto y dirección web elegida.</li>
        <li>Datos de la cuenta: contraseña (guardada solo de forma cifrada e irreversible), perfiles, fecha de aceptación de los términos y su versión.</li>
        <li>Datos técnicos y de uso: dirección IP, tipo de navegador y dispositivo, fecha y hora de acceso y registros de seguridad (bitácora).</li>
        <li>Verificación contra abuso: la información que la herramienta reCAPTCHA de Google recaba del navegador para distinguir personas de programas automáticos.</li>
      </ul>
    ),
  },
  {
    titulo: 'Para qué usamos tus datos',
    cuerpo: (
      <>
        <p>Finalidades necesarias para el servicio:</p>
        <ul>
          <li>Crear y administrar la cuenta de la escuela y de cada persona, y permitir el inicio de sesión.</li>
          <li>Enviar invitaciones, ligas para recuperar la contraseña y avisos sobre el servicio.</li>
          <li>Proteger la plataforma: prevenir fraudes y accesos indebidos y llevar la bitácora de seguridad.</li>
          <li>Dar soporte, atender aclaraciones, facturar y cumplir obligaciones legales.</li>
        </ul>
        <p>Finalidades adicionales (puedes negarte sin que afecte el servicio): enviar novedades de la plataforma y encuestas de satisfacción. Para negarte, escribe a [CORREO DE CONTACTO].</p>
      </>
    ),
  },
  {
    titulo: 'Transferencias y proveedores',
    cuerpo: (
      <>
        <p>No vendemos ni rentamos datos personales. Para operar la plataforma compartimos datos con proveedores que nos prestan servicios (encargados), como alojamiento y base de datos en la nube, envío de correos, verificación reCAPTCHA y procesamiento de pagos. Ellos solo pueden usarlos para prestarnos ese servicio, y algunos pueden estar fuera de México.</p>
        <p>Solo transferiremos datos a terceros sin tu consentimiento en los casos que permite la LFPDPPP, por ejemplo, cuando lo requiera una autoridad competente.</p>
      </>
    ),
  },
  {
    titulo: 'Derechos ARCO y revocación del consentimiento',
    cuerpo: (
      <>
        <p>Puedes pedir el Acceso a tus datos, su Rectificación si son inexactos, su Cancelación u Oponerte a su uso para ciertos fines (derechos ARCO), así como revocar tu consentimiento o limitar el uso de tus datos.</p>
        <p>Envía tu solicitud a [CORREO DE CONTACTO] con tu nombre, un medio para responderte, el documento que acredite tu identidad (o la de tu representante) y la descripción clara de lo que pides. Te responderemos en los plazos que establece la LFPDPPP.</p>
        <p>Si tus datos los capturó una escuela (por ejemplo, como madre, padre, tutor o alumno), también puedes dirigir tu solicitud a esa escuela, que es la responsable de ellos.</p>
      </>
    ),
  },
  {
    titulo: 'Cookies y almacenamiento en el navegador',
    cuerpo: (
      <p>Guardamos en tu navegador lo indispensable para que la plataforma funcione: tu sesión, el tema claro u oscuro y el idioma de las pantallas de acceso. No usamos cookies de publicidad. En el registro y en las invitaciones, Google reCAPTCHA puede usar sus propias cookies conforme a su política de privacidad.</p>
    ),
  },
  {
    titulo: 'Seguridad',
    cuerpo: (
      <p>Aplicamos medidas administrativas, técnicas y físicas para proteger los datos: conexiones cifradas, contraseñas cifradas, separación de los datos de cada escuela, control de acceso por perfil y bitácora de cambios.</p>
    ),
  },
  {
    titulo: 'Cambios a este aviso y contacto',
    cuerpo: (
      <>
        <p>Cualquier cambio a este aviso se publicará en esta misma página con su nueva versión y, si es importante, lo avisaremos dentro de la plataforma o por correo.</p>
        <p>Contacto de privacidad: [CORREO DE CONTACTO] · [TELÉFONO] · [DOMICILIO].</p>
      </>
    ),
  },
]

/** /aviso-privacidad: aviso de privacidad de la plataforma (borrador). */
export function AvisoPrivacidad() {
  const { t } = useIdioma()
  return <DocumentoLegal id="aviso-privacidad" titulo={t.legal.avisoTitulo} subtitulo={t.legal.avisoSub} secciones={SECCIONES} />
}
