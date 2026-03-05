type MapEventHandler = (...args: unknown[]) => void

export interface AMapMarkerLike {
  on: (eventName: string, handler: MapEventHandler) => void
}

export interface AMapMapLike {
  addControl: (control: unknown) => void
  add: (overlay: unknown[] | unknown) => void
  remove: (overlay: unknown[] | unknown) => void
  clearMap: () => void
  setFitView: (
    overlays?: unknown[] | unknown,
    immediately?: boolean,
    avoid?: number[],
    maxZoom?: number
  ) => void
  setCenter: (position: [number, number], immediately?: boolean) => void
  setZoomAndCenter: (
    zoom: number,
    center: [number, number],
    immediately?: boolean
  ) => void
  getZoom: () => number
  setZoom: (zoom: number, immediately?: boolean) => void
  destroy: () => void
  on: (eventName: string, handler: MapEventHandler) => void
}

export interface AMapNamespace {
  Map: new (
    container: string | HTMLDivElement,
    options: Record<string, unknown>
  ) => AMapMapLike
  Marker: new (options: Record<string, unknown>) => AMapMarkerLike
  Polygon: new (options: Record<string, unknown>) => unknown
  Pixel: new (x: number, y: number) => unknown
  Scale: new () => unknown
  ToolBar: new () => unknown
  DistrictSearch: new (options: Record<string, unknown>) => {
    search: (
      keyword: string,
      callback: (status: string, result: unknown) => void
    ) => void
  }
  plugin?: (plugins: string | string[], callback?: () => void) => void
}

declare global {
  interface Window {
    AMap?: AMapNamespace
    _AMapSecurityConfig?: {
      securityJsCode?: string
    }
  }
}

const SCRIPT_ID = "sales-map-amap-sdk"
let amapLoadPromise: Promise<AMapNamespace> | null = null

export function getAmapJsKey() {
  return (process.env.NEXT_PUBLIC_AMAP_KEY ?? "").trim()
}

export function loadAmapScript() {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("仅支持在浏览器端加载高德地图"))
  }

  if (window.AMap) {
    if (window.AMap.DistrictSearch) return Promise.resolve(window.AMap)
    if (typeof window.AMap.plugin === "function") {
      return new Promise<AMapNamespace>((resolve) => {
        window.AMap!.plugin?.(["AMap.DistrictSearch"], () => {
          resolve(window.AMap as AMapNamespace)
        })
      })
    }
    return Promise.resolve(window.AMap)
  }
  if (amapLoadPromise) return amapLoadPromise

  const key = getAmapJsKey()
  if (!key) {
    return Promise.reject(
      new Error("缺少 NEXT_PUBLIC_AMAP_KEY，无法加载高德地图")
    )
  }

  const securityJsCode = (process.env.NEXT_PUBLIC_AMAP_SECURITY_JS_CODE ?? "").trim()
  if (securityJsCode) {
    window._AMapSecurityConfig = { securityJsCode }
  }

  amapLoadPromise = new Promise<AMapNamespace>((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener("load", () => {
        if (window.AMap) resolve(window.AMap)
      })
      existing.addEventListener("error", () => {
        reject(new Error("高德地图脚本加载失败"))
      })
      return
    }

    const script = document.createElement("script")
    script.id = SCRIPT_ID
    script.type = "text/javascript"
    script.async = true
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(
      key
    )}&plugin=AMap.Scale,AMap.ToolBar,AMap.DistrictSearch`

    script.onload = () => {
      if (window.AMap) {
        resolve(window.AMap)
      } else {
        reject(new Error("高德地图脚本已加载，但 AMap 对象不可用"))
      }
    }
    script.onerror = () => reject(new Error("高德地图脚本加载失败"))
    document.head.appendChild(script)
  })

  return amapLoadPromise
}
