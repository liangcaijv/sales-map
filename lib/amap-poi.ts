export interface AmapPoiOption {
  id: string
  name: string
  address: string
  lng: number
  lat: number
  type: string
}

export interface AmapGeoInfo {
  cityName: string
  districtName?: string
  streetName?: string
  adcode?: string
  formattedAddress?: string
}

interface AmapPlaceRaw {
  id?: string
  name?: string
  location?: string
  address?: string
  pname?: string
  cityname?: string
  adname?: string
  type?: string
}

interface AmapTipRaw {
  id?: string
  name?: string
  address?: string
  location?: string
  district?: string
  typecode?: string
}

interface AmapPlaceTextResponse {
  status: string
  info?: string
  pois?: AmapPlaceRaw[]
}

interface AmapInputTipsResponse {
  status: string
  info?: string
  tips?: AmapTipRaw[]
}

interface AmapReverseGeocodeResponse {
  status: string
  info?: string
  regeocode?: {
    formatted_address?: string
    addressComponent?: {
      city?: string | string[]
      district?: string
      township?: string
      streetNumber?: {
        street?: string
      }
      adcode?: string
    }
  }
}

interface AmapDistrictNode {
  name?: string
  adcode?: string
  level?: string
  polyline?: string
  districts?: AmapDistrictNode[]
}

interface AmapDistrictResponse {
  status: string
  info?: string
  districts?: AmapDistrictNode[]
}

interface DistrictCandidate {
  name: string
  level: string
  paths: [number, number][][]
}

function getAmapSearchKey() {
  return (
    process.env.NEXT_PUBLIC_AMAP_WEB_SERVICE_KEY ??
    process.env.NEXT_PUBLIC_AMAP_KEY ??
    ""
  ).trim()
}

function parseLocation(location: string) {
  const [lng, lat] = location.split(",").map((v) => Number.parseFloat(v))
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
  return { lng, lat }
}

function buildAddress(raw: AmapPlaceRaw) {
  const composed = [raw.pname, raw.cityname, raw.adname, raw.address]
    .filter(Boolean)
    .join("")
    .trim()
  return composed || "未知地址"
}

async function fetchAmapJson<T>(path: string, params: Record<string, string>) {
  const key = getAmapSearchKey()
  if (!key) {
    throw new Error("缺少 NEXT_PUBLIC_AMAP_KEY 或 NEXT_PUBLIC_AMAP_WEB_SERVICE_KEY")
  }

  const url = new URL(`https://restapi.amap.com${path}`)
  url.searchParams.set("key", key)
  Object.entries(params).forEach(([paramKey, value]) => {
    url.searchParams.set(paramKey, value)
  })

  const response = await fetch(url.toString())
  if (!response.ok) {
    throw new Error(`高德接口请求失败（HTTP ${response.status}）`)
  }

  return (await response.json()) as T
}

async function searchByPlaceText(keyword: string, city: string, page: number) {
  const data = await fetchAmapJson<AmapPlaceTextResponse>("/v3/place/text", {
    keywords: keyword,
    city,
    citylimit: "true",
    offset: "20",
    page: String(page),
    extensions: "base",
  })
  if (data.status !== "1") {
    throw new Error(data.info || "高德位置检索失败")
  }

  return (data.pois ?? []).flatMap((poi) => {
    if (!poi.id || !poi.name || !poi.location) return []
    const location = parseLocation(poi.location)
    if (!location) return []
    return [
      {
        id: poi.id,
        name: poi.name,
        address: buildAddress(poi),
        lng: location.lng,
        lat: location.lat,
        type: poi.type ?? "",
      } satisfies AmapPoiOption,
    ]
  })
}

async function searchByInputTips(keyword: string, city: string) {
  const data = await fetchAmapJson<AmapInputTipsResponse>("/v3/assistant/inputtips", {
    keywords: keyword,
    city,
    citylimit: "true",
    datatype: "poi",
  })
  if (data.status !== "1") {
    throw new Error(data.info || "高德联想词检索失败")
  }

  return (data.tips ?? []).flatMap((tip) => {
    if (!tip.name || !tip.location) return []
    const location = parseLocation(tip.location)
    if (!location) return []
    return [
      {
        id: tip.id || `${tip.name}-${tip.location}`,
        name: tip.name,
        address: [tip.district, tip.address].filter(Boolean).join(""),
        lng: location.lng,
        lat: location.lat,
        type: tip.typecode ?? "",
      } satisfies AmapPoiOption,
    ]
  })
}

function mergeSearchResults(lists: AmapPoiOption[][]) {
  const merged = lists.flat()
  const deduped = new Map<string, AmapPoiOption>()

  merged.forEach((item) => {
    const key = item.id || `${item.name}-${item.lng}-${item.lat}`
    if (!deduped.has(key)) deduped.set(key, item)
  })

  return Array.from(deduped.values())
}

export async function searchAmapPois(keyword: string, city: string) {
  const cleanKeyword = keyword.trim()
  if (!cleanKeyword) return []

  const [tips, page1, page2, page3] = await Promise.all([
    searchByInputTips(cleanKeyword, city).catch(() => []),
    searchByPlaceText(cleanKeyword, city, 1),
    searchByPlaceText(cleanKeyword, city, 2).catch(() => []),
    searchByPlaceText(cleanKeyword, city, 3).catch(() => []),
  ])

  return mergeSearchResults([tips, page1, page2, page3])
}

export async function reverseGeocode(lng: number, lat: number) {
  const data = await fetchAmapJson<AmapReverseGeocodeResponse>("/v3/geocode/regeo", {
    location: `${lng},${lat}`,
    extensions: "base",
    radius: "1000",
  })

  if (data.status !== "1") {
    throw new Error(data.info || "逆地理编码失败")
  }

  const component = data.regeocode?.addressComponent
  if (!component) return null

  const cityRaw = component.city
  const cityName = Array.isArray(cityRaw)
    ? cityRaw[0] || component.district || ""
    : cityRaw || component.district || ""
  const streetName = component.township || component.streetNumber?.street || ""

  return {
    cityName,
    districtName: component.district || undefined,
    streetName: streetName || undefined,
    adcode: component.adcode || undefined,
    formattedAddress: data.regeocode?.formatted_address,
  } satisfies AmapGeoInfo
}

function parsePolylines(polyline: string) {
  return polyline
    .split("|")
    .map((segment) =>
      segment
        .split(";")
        .map((point) => point.split(",").map((value) => Number.parseFloat(value)))
        .filter((pair): pair is [number, number] => {
          return pair.length === 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1])
        })
    )
    .filter((path) => path.length >= 3)
}

async function queryDistrictCandidates(
  keyword: string,
  options?: {
    level?: "country" | "province" | "city" | "district" | "street" | "business"
    subdistrict?: "0" | "1" | "2" | "3"
  }
) {
  const data = await fetchAmapJson<AmapDistrictResponse>("/v3/config/district", {
    keywords: keyword,
    subdistrict: options?.subdistrict ?? "0",
    extensions: "all",
    ...(options?.level ? { level: options.level } : {}),
  })
  if (data.status !== "1") return []

  return (data.districts ?? []).flatMap((district) => {
    if (!district.polyline || !district.name || !district.level) return []
    const paths = parsePolylines(district.polyline)
    if (paths.length === 0) return []
    return [
      {
        name: district.name,
        level: district.level,
        paths,
      } satisfies DistrictCandidate,
    ]
  })
}

async function queryDistrictTree(keyword: string, subdistrict: "2" | "3" = "3") {
  const data = await fetchAmapJson<AmapDistrictResponse>("/v3/config/district", {
    keywords: keyword,
    subdistrict,
    extensions: "base",
  })
  if (data.status !== "1") return []
  return data.districts ?? []
}

function normalizeStreetKeyword(streetName?: string) {
  if (!streetName) return ""
  return streetName.replace(/街道|镇|乡|办事处/g, "")
}

function flattenDistrictNodes(nodes: AmapDistrictNode[]) {
  const result: AmapDistrictNode[] = []
  const walk = (currentNodes: AmapDistrictNode[]) => {
    currentNodes.forEach((node) => {
      result.push(node)
      if (node.districts && node.districts.length > 0) {
        walk(node.districts)
      }
    })
  }
  walk(nodes)
  return result
}

function pickStreetPaths(candidates: DistrictCandidate[], streetName: string) {
  const normalizedStreet = normalizeStreetKeyword(streetName)
  if (!normalizedStreet) return []

  const matchByStreetLevel = candidates.find((item) => {
    const normalizedName = normalizeStreetKeyword(item.name)
    return item.level === "street" && normalizedName.includes(normalizedStreet)
  })
  if (matchByStreetLevel) return matchByStreetLevel.paths

  const matchByName = candidates.find((item) => {
    const normalizedName = normalizeStreetKeyword(item.name)
    return normalizedName.includes(normalizedStreet)
  })
  return matchByName?.paths ?? []
}

async function queryStreetAdcodeByTree(params: {
  cityName: string
  districtName?: string
  streetName: string
}) {
  const { cityName, districtName, streetName } = params
  const normalizedStreet = normalizeStreetKeyword(streetName)
  if (!normalizedStreet) return undefined

  const keywordList = [
    [cityName, districtName].filter(Boolean).join(""),
    cityName,
  ]

  for (const keyword of keywordList) {
    if (!keyword) continue
    const treeNodes = await queryDistrictTree(keyword, "3")
    const flatNodes = flattenDistrictNodes(treeNodes)
    const matched = flatNodes.find((node) => {
      const normalizedName = normalizeStreetKeyword(node.name ?? "")
      return (
        normalizedName.includes(normalizedStreet) &&
        (node.level === "street" || node.level === "township")
      )
    })
    if (matched?.adcode) return matched.adcode

    const fallback = flatNodes.find((node) => {
      const normalizedName = normalizeStreetKeyword(node.name ?? "")
      return normalizedName.includes(normalizedStreet) && Boolean(node.adcode)
    })
    if (fallback?.adcode) return fallback.adcode
  }

  return undefined
}

export async function fetchCityBoundary(cityName: string) {
  if (!cityName) return []
  const candidates = await queryDistrictCandidates(cityName)
  const preferred =
    candidates.find((item) => item.level === "city" && item.name.includes(cityName)) ??
    candidates.find((item) => item.level === "city") ??
    candidates[0]
  return preferred?.paths ?? []
}

export async function fetchStreetBoundary(params: {
  cityName: string
  districtName?: string
  streetName?: string
}) {
  const { cityName, districtName, streetName } = params
  if (!cityName || !streetName) return []

  const keywordList = [
    [cityName, districtName, streetName].filter(Boolean).join(""),
    [cityName, streetName].filter(Boolean).join(""),
    streetName,
  ]

  for (const keyword of keywordList) {
    if (!keyword) continue
    const streetLevelCandidates = await queryDistrictCandidates(keyword, {
      level: "street",
      subdistrict: "0",
    })
    const streetPaths = pickStreetPaths(streetLevelCandidates, streetName)
    if (streetPaths.length > 0) return streetPaths
  }

  for (const keyword of keywordList) {
    if (!keyword) continue
    const candidates = await queryDistrictCandidates(keyword)
    const streetPaths = pickStreetPaths(candidates, streetName)
    if (streetPaths.length > 0) return streetPaths
  }

  const streetAdcode = await queryStreetAdcodeByTree({
    cityName,
    districtName,
    streetName,
  })
  if (streetAdcode) {
    const byAdcode = await queryDistrictCandidates(streetAdcode)
    const streetPaths = pickStreetPaths(byAdcode, streetName)
    if (streetPaths.length > 0) return streetPaths
  }

  return []
}
