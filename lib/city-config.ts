const DEFAULT_CITY = "成都市"
const DEFAULT_CENTER: [number, number] = [104.0668, 30.5728]

function parseCenter(raw: string | undefined) {
  if (!raw) return DEFAULT_CENTER
  const [lng, lat] = raw.split(",").map((value) => Number.parseFloat(value.trim()))
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return DEFAULT_CENTER
  return [lng, lat] as [number, number]
}

export const TARGET_CITY = (process.env.NEXT_PUBLIC_TARGET_CITY ?? DEFAULT_CITY).trim() || DEFAULT_CITY
export const TARGET_CITY_CENTER = parseCenter(process.env.NEXT_PUBLIC_TARGET_CITY_CENTER)
