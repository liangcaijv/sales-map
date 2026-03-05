export type CustomerGrade = "1A" | "2A" | "3A" | "4A" | "5A"
export type ChannelType = "餐饮" | "商超" | "门店"

export interface Customer {
  id: string
  name: string
  grade: CustomerGrade
  quantity: number
  channelType: ChannelType
  lng: number
  lat: number
  cityName: string
  districtName?: string
  streetName?: string
  adcode?: string
  address?: string
  poiId?: string
}

export const GRADE_COLORS: Record<CustomerGrade, string> = {
  "1A": "#b8860b",
  "2A": "#c9a032",
  "3A": "#d4b85c",
  "4A": "#e0cc85",
  "5A": "#ecdaab",
}

export const GRADE_LABELS: Record<CustomerGrade, string> = {
  "1A": "核心客户",
  "2A": "重点客户",
  "3A": "潜力客户",
  "4A": "一般客户",
  "5A": "新增客户",
}

export const CHANNEL_LABELS: Record<ChannelType, string> = {
  "餐饮": "餐饮",
  "商超": "商超",
  "门店": "门店",
}
