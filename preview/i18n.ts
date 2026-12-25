import i18next, { type i18n as I18nInstance } from 'i18next'

import enUS from '../i18n/en-US.json'
import jaJP from '../i18n/ja-JP.json'
import koKR from '../i18n/ko-KR.json'
import zhCN from '../i18n/zh-CN.json'
import zhTW from '../i18n/zh-TW.json'

export const LANGUAGES = ['en-US', 'ja-JP', 'ko-KR', 'zh-CN', 'zh-TW'] as const

export type Language = (typeof LANGUAGES)[number]

export const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value)

const resourceEnUS: Record<string, string> = {
  吹雪: 'Fubuki',
  吹雪改: 'Fubuki Kai',
  吹雪改二: 'Fubuki Kai Ni',
  綾波: 'Ayanami',
  綾波改二: 'Ayanami Kai Ni',
  川内: 'Sendai',
  川内改二: 'Sendai Kai Ni',
  愛宕: 'Atago',
  金剛: 'Kongou',
  金剛改二丙: 'Kongou Kai Ni C',
  大和: 'Yamato',
  大和改二: 'Yamato Kai Ni',
  翔鶴: 'Shoukaku',
  翔鶴改: 'Shoukaku Kai',
  翔鶴改二甲: 'Shoukaku Kai Ni A',
  翔鶴改二: 'Shoukaku Kai Ni',
  伊19: 'I-19',
  択捉: 'Etorofu',
  明石: 'Akashi',
  明石改: 'Akashi Kai',
}

const resourceZhCN: Record<string, string> = {
  吹雪: '吹雪',
  吹雪改: '吹雪改',
  吹雪改二: '吹雪改二',
  綾波: '绫波',
  綾波改二: '绫波改二',
  川内: '川内',
  川内改二: '川内改二',
  愛宕: '爱宕',
  金剛: '金刚',
  金剛改二丙: '金刚改二丙',
  大和: '大和',
  大和改二: '大和改二',
  翔鶴: '翔鹤',
  翔鶴改: '翔鹤改',
  翔鶴改二甲: '翔鹤改二甲',
  翔鶴改二: '翔鹤改二',
  伊19: '伊19',
  択捉: '择捉',
  明石: '明石',
  明石改: '明石改',
}

const resourceZhTW: Record<string, string> = {
  吹雪: '吹雪',
  吹雪改: '吹雪改',
  吹雪改二: '吹雪改二',
  綾波: '綾波',
  綾波改二: '綾波改二',
  川内: '川內',
  川内改二: '川內改二',
  愛宕: '愛宕',
  金剛: '金剛',
  金剛改二丙: '金剛改二丙',
  大和: '大和',
  大和改二: '大和改二',
  翔鶴: '翔鶴',
  翔鶴改: '翔鶴改',
  翔鶴改二甲: '翔鶴改二甲',
  翔鶴改二: '翔鶴改二',
  伊19: '伊19',
  択捉: '擇捉',
  明石: '明石',
  明石改: '明石改',
}

const resourceKoKR: Record<string, string> = {
  吹雪: '후부키',
  吹雪改: '후부키 개',
  吹雪改二: '후부키 개2',
  綾波: '아야나미',
  綾波改二: '아야나미 개2',
  川内: '센다이',
  川内改二: '센다이 개2',
  愛宕: '아타고',
  金剛: '콘고',
  金剛改二丙: '콘고 개2 병',
  大和: '야마토',
  大和改二: '야마토 개2',
  翔鶴: '쇼카쿠',
  翔鶴改: '쇼카쿠 개',
  翔鶴改二甲: '쇼카쿠 개2 갑',
  翔鶴改二: '쇼카쿠 개2',
  伊19: '이-19',
  択捉: '에토로후',
  明石: '아카시',
  明石改: '아카시 개',
}

const resourceJaJP: Record<string, string> = Object.fromEntries(
  Object.keys(resourceEnUS).map((key) => [key, key]),
)

const resources = {
  'en-US': { 'poi-plugin-secretary': enUS, resources: resourceEnUS },
  'ja-JP': { 'poi-plugin-secretary': jaJP, resources: resourceJaJP },
  'ko-KR': { 'poi-plugin-secretary': koKR, resources: resourceKoKR },
  'zh-CN': { 'poi-plugin-secretary': zhCN, resources: resourceZhCN },
  'zh-TW': { 'poi-plugin-secretary': zhTW, resources: resourceZhTW },
}

export const i18n: I18nInstance = i18next.createInstance()

i18n.init({
  defaultNS: 'poi-plugin-secretary',
  fallbackLng: 'en-US',
  initAsync: false,
  interpolation: { escapeValue: false },
  lng: 'en-US',
  ns: ['poi-plugin-secretary', 'resources'],
  resources,
})

export const setLanguage = (language: Language) => {
  if (i18n.language !== language) {
    void i18n.changeLanguage(language)
  }
}

// Reproduces poi's host key normalization (`escapeI18nKey` in views/utils/tools.ts).
export const escapeI18nKey = (key: string): string =>
  key.replace(/\.\W/g, '').replace(/\.$/, '').replace(/:\s/g, '').replace(/:$/, '')

export default i18n
