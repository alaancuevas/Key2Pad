import type { Language } from '../i18n/translations'

export const EULA_VERSION = '2.0.0'

export interface LegalSection {
  title: string
  body: string
  highlight?: 'warning'
}

interface BilingualSection {
  title: { es: string; en: string }
  body: { es: string; en: string }
  highlight?: 'warning'
}

const TERMS_OF_USE_RAW: BilingualSection[] = [
  {
    title: { es: 'Licencia', en: 'License' },
    body: {
      es: 'Key2Pad es software libre y gratuito, publicado bajo la licencia MIT. Podés usarlo, copiarlo, modificarlo y redistribuirlo según los términos de esa licencia. El texto completo está en el archivo LICENSE del repositorio.',
      en: 'Key2Pad is free and open-source software released under the MIT License. You may use, copy, modify and redistribute it under the terms of that license. The full text is in the LICENSE file of the repository.'
    }
  },
  {
    title: { es: 'Sin garantía', en: 'No warranty' },
    body: {
      es: 'El software se ofrece tal cual está, sin garantías de ningún tipo. Los autores no son responsables de daños derivados de su uso.',
      en: 'The software is provided as is, without warranty of any kind. The authors are not liable for any damage arising from its use.'
    }
  },
  {
    title: { es: 'Actualizaciones', en: 'Updates' },
    body: {
      es: 'Key2Pad puede buscar actualizaciones y avisarte cuando hay una versión nueva. Nada se descarga ni se instala sin que lo confirmes. Podés desactivar la búsqueda desde Ajustes.',
      en: 'Key2Pad may check for updates and notify you when a new version is available. Nothing is downloaded or installed without your confirmation. You can disable the check from Settings.'
    }
  }
]

const PRIVACY_POLICY_RAW: BilingualSection[] = [
  {
    title: { es: 'Datos que recopilamos', en: 'Data we collect' },
    body: {
      es: 'Ninguno. Key2Pad funciona en tu computadora, sin cuentas ni registro. No recopila ni envía pulsaciones de teclas, datos de juego ni estadísticas de uso. Tus perfiles y ajustes se guardan solo en tu equipo.',
      en: 'None. Key2Pad runs on your computer, with no accounts and no sign-up. It does not collect or send keystrokes, gameplay data or usage statistics. Your profiles and settings are stored only on your machine.'
    }
  },
  {
    title: { es: 'Conexiones a internet', en: 'Internet connections' },
    body: {
      es: 'La aplicación se conecta a dos servicios: GitHub, para saber si hay una versión nueva y descargarla cuando lo pedís, y el CDN público de Steam, para mostrar las portadas de los juegos en la lista de perfiles. Esos servicios reciben tu dirección IP, como cualquier sitio que visitás. Key2Pad no les envía nada más.',
      en: 'The app connects to two services: GitHub, to find out whether a new version exists and to download it when you ask, and the public Steam CDN, to show game covers in the profile list. Those services receive your IP address, like any site you visit. Key2Pad sends them nothing else.'
    }
  },
  {
    title: { es: 'Drivers de terceros', en: 'Third-party drivers' },
    body: {
      es: 'ViGEmBus y HidHide son componentes de código abierto de terceros, desarrollados por Nefarius Software Solutions. Key2Pad no controla ni se hace responsable de su comportamiento.',
      en: 'ViGEmBus and HidHide are third-party open-source components by Nefarius Software Solutions. Key2Pad does not control or take responsibility for their behavior.'
    }
  },
  {
    title: { es: 'Importante: bans en juegos online', en: 'Important: Online game bans' },
    body: {
      es: 'Key2Pad emula un controlador Xbox 360 virtual a nivel driver. Algunos juegos online con sistemas anti-cheat agresivos (Easy Anti-Cheat, BattlEye, Vanguard) pueden detectar controladores virtuales y banear cuentas. KEY2PAD NO SE HACE RESPONSABLE DE SUSPENSIONES, BANS O PENALIZACIONES de cuentas resultantes del uso de este software en juegos online. Usalo bajo tu propio riesgo en entornos online.',
      en: 'Key2Pad emulates a virtual Xbox 360 controller at the driver level. Some online games with aggressive anti-cheat systems (Easy Anti-Cheat, BattlEye, Vanguard) may detect virtual controllers and flag accounts. KEY2PAD TAKES NO RESPONSIBILITY FOR ANY ACCOUNT SUSPENSIONS, BANS, OR PENALTIES resulting from use of this software in online games. Use at your own risk in online environments.'
    },
    highlight: 'warning'
  },
  {
    title: { es: 'Contacto', en: 'Contact' },
    body: {
      es: 'Para preguntas o reportes, abrí un issue en github.com/alaancuevas/Key2Pad.',
      en: 'For questions or reports, open an issue at github.com/alaancuevas/Key2Pad.'
    }
  }
]

function localize(sections: BilingualSection[], lang: Language): LegalSection[] {
  return sections.map((s) => ({
    title: s.title[lang],
    body: s.body[lang],
    highlight: s.highlight
  }))
}

export function getTermsOfUse(lang: Language): LegalSection[] {
  return localize(TERMS_OF_USE_RAW, lang)
}

export function getPrivacyPolicy(lang: Language): LegalSection[] {
  return localize(PRIVACY_POLICY_RAW, lang)
}
