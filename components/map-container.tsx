"use client"

import { useEffect, useRef, useState } from "react"
import { MapPin, Navigation, X } from "lucide-react"
import { TARGET_CITY, TARGET_CITY_CENTER } from "@/lib/city-config"
import { getAmapJsKey, loadAmapScript, type AMapMapLike, type AMapMarkerLike } from "@/lib/amap-loader"
import { fetchCityBoundary } from "@/lib/amap-poi"
import { GRADE_COLORS, GRADE_LABELS, type Customer } from "@/lib/types"

type LngLatTuple = [number, number]

let streetGeoJsonCache: GeoJSON.FeatureCollection | null = null

async function loadStreetGeoJson() {
  if (streetGeoJsonCache) return streetGeoJsonCache
  const res = await fetch("/chengdu-streets.geojson")
  streetGeoJsonCache = await res.json() as GeoJSON.FeatureCollection
  return streetGeoJsonCache
}

function normalizeStreetName(name: string) {
  return name.replace(/街道|镇|乡|办事处/g, "").trim()
}

async function fetchStreetBoundaryFromGeoJson(streetName: string): Promise<LngLatTuple[][]> {
  if (!streetName) return []
  const geojson = await loadStreetGeoJson()
  const normalized = normalizeStreetName(streetName)
  const feature = geojson.features.find((f) => {
    const name = (f.properties as { name?: string })?.name ?? ""
    return normalizeStreetName(name).includes(normalized) || normalized.includes(normalizeStreetName(name))
  })
  if (!feature) return []

  const geom = feature.geometry
  if (geom.type === "Polygon") {
    return (geom.coordinates[0] as [number, number][]).length >= 3
      ? [geom.coordinates[0] as LngLatTuple[]]
      : []
  }
  if (geom.type === "MultiPolygon") {
    return (geom.coordinates as [number, number][][][])
      .map((poly) => poly[0] as LngLatTuple[])
      .filter((ring) => ring.length >= 3)
  }
  return []
}

interface MapContainerProps {
  customers: Customer[]
  selectedCustomer: Customer | null
  onSelectCustomer: (customer: Customer) => void
  onDismissPopup: () => void
}

function createMarkerContent(customer: Customer, isSelected: boolean) {
  const size = isSelected ? 32 : 26
  const marker = document.createElement("div")
  marker.style.width = `${size}px`
  marker.style.height = `${size}px`
  marker.style.borderRadius = "9999px"
  marker.style.background = GRADE_COLORS[customer.grade]
  marker.style.border = isSelected ? "2px solid #1f2937" : "2px solid #ffffff"
  marker.style.boxShadow = isSelected
    ? "0 0 0 4px rgba(31, 41, 55, 0.18)"
    : "0 2px 8px rgba(0,0,0,0.25)"
  marker.style.display = "flex"
  marker.style.alignItems = "center"
  marker.style.justifyContent = "center"
  marker.style.fontSize = isSelected ? "11px" : "10px"
  marker.style.fontWeight = "700"
  marker.style.color =
    customer.grade === "1A" || customer.grade === "2A" ? "#ffffff" : "#3d2000"
  marker.textContent = customer.grade
  return { marker, size }
}

function calcBounds(paths: LngLatTuple[][]) {
  let minLng = Number.POSITIVE_INFINITY
  let minLat = Number.POSITIVE_INFINITY
  let maxLng = Number.NEGATIVE_INFINITY
  let maxLat = Number.NEGATIVE_INFINITY

  paths.forEach((path) => {
    path.forEach(([lng, lat]) => {
      minLng = Math.min(minLng, lng)
      minLat = Math.min(minLat, lat)
      maxLng = Math.max(maxLng, lng)
      maxLat = Math.max(maxLat, lat)
    })
  })

  if (
    !Number.isFinite(minLng) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLng) ||
    !Number.isFinite(maxLat)
  ) {
    return null
  }

  return { minLng, minLat, maxLng, maxLat }
}

export function MapContainer({
  customers,
  selectedCustomer,
  onSelectCustomer,
  onDismissPopup,
}: MapContainerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<AMapMapLike | null>(null)
  const markersRef = useRef<AMapMarkerLike[]>([])
  const cityBoundaryRef = useRef<unknown[]>([])
  const streetBoundaryRef = useRef<unknown[]>([])
  const streetRequestIdRef = useRef(0)
  const hasFittedRef = useRef(false)

  const [isMapReady, setIsMapReady] = useState(false)
  const [mapError, setMapError] = useState<string | null>(null)
  const [showPopup, setShowPopup] = useState(false)

  useEffect(() => {
    let mounted = true

    if (!mapContainerRef.current) return
    if (!getAmapJsKey()) {
      setMapError("请先配置 NEXT_PUBLIC_AMAP_KEY，再使用地图功能")
      return
    }

    loadAmapScript()
      .then(async (AMap) => {
        if (!mounted || !mapContainerRef.current) return

        const map = new AMap.Map(mapContainerRef.current, {
          zoom: 11,
          center: TARGET_CITY_CENTER,
          resizeEnable: true,
          mapStyle: "amap://styles/normal",
          zooms: [10, 18],
        })
        map.addControl(new AMap.Scale())
        map.addControl(new AMap.ToolBar())
        ;(map as unknown as { setCity?: (cityName: string) => void }).setCity?.(TARGET_CITY)
        map.on("click", () => {
          setShowPopup(false)
          onDismissPopup()
        })

        mapRef.current = map
        setIsMapReady(true)
        setMapError(null)

        try {
          const cityPaths = await fetchCityBoundary(TARGET_CITY)
          if (!mounted || !mapRef.current || !window.AMap || cityPaths.length === 0) return

          const polygons = cityPaths.map((path) => {
            return new window.AMap!.Polygon({
              path,
              strokeColor: "#8a8f99",
              strokeWeight: 1,
              strokeOpacity: 0.4,
              fillColor: "#e2e8f0",
              fillOpacity: 0.06,
              zIndex: 5,
            })
          })

          cityBoundaryRef.current = polygons
          mapRef.current.add(polygons)

          const bounds = calcBounds(cityPaths)
          if (bounds && (window.AMap as unknown as { Bounds?: new (...args: unknown[]) => unknown }).Bounds) {
            const AMapWithBounds = window.AMap as unknown as {
              Bounds: new (southWest: LngLatTuple, northEast: LngLatTuple) => unknown
            }
            const limitBounds = new AMapWithBounds.Bounds(
              [bounds.minLng, bounds.minLat],
              [bounds.maxLng, bounds.maxLat]
            )
            ;(
              mapRef.current as unknown as {
                setLimitBounds?: (value: unknown) => void
              }
            ).setLimitBounds?.(limitBounds)
          }
        } catch {
          // Do not block map rendering when boundary service fails.
        }
      })
      .catch((error: unknown) => {
        if (!mounted) return
        const message = error instanceof Error ? error.message : "高德地图加载失败"
        setMapError(message)
      })

    return () => {
      mounted = false
      if (mapRef.current) {
        mapRef.current.destroy()
        mapRef.current = null
      }
      markersRef.current = []
      cityBoundaryRef.current = []
      streetBoundaryRef.current = []
      hasFittedRef.current = false
      setIsMapReady(false)
    }
  }, [onDismissPopup])

  useEffect(() => {
    hasFittedRef.current = false
  }, [customers.length])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapReady || typeof window === "undefined" || !window.AMap) return

    if (markersRef.current.length > 0) map.remove(markersRef.current)

    const markers: AMapMarkerLike[] = customers.map((customer) => {
      const isSelected = selectedCustomer?.id === customer.id
      const { marker, size } = createMarkerContent(customer, isSelected)
      const amapMarker = new window.AMap!.Marker({
        position: [customer.lng, customer.lat],
        content: marker,
        offset: new window.AMap!.Pixel(-(size / 2), -(size / 2)),
        title: customer.name,
      })
      amapMarker.on("click", () => onSelectCustomer(customer))
      return amapMarker
    })

    markersRef.current = markers
    if (markers.length > 0) map.add(markers)

    if (selectedCustomer) {
      map.setCenter([selectedCustomer.lng, selectedCustomer.lat], true)
      if (map.getZoom() < 13) map.setZoom(13, true)
      setShowPopup(true)
      return
    }

    if (!hasFittedRef.current && markers.length > 0) {
      map.setFitView(markers, false, [80, 80, 80, 80], 14)
      hasFittedRef.current = true
    } else if (markers.length === 0) {
      map.setZoomAndCenter(11, TARGET_CITY_CENTER, true)
    }
  }, [customers, isMapReady, onSelectCustomer, selectedCustomer])

  useEffect(() => {
    if (!selectedCustomer) {
      setShowPopup(false)
    }
  }, [selectedCustomer])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !isMapReady || !selectedCustomer || typeof window === "undefined" || !window.AMap) {
      if (map && streetBoundaryRef.current.length > 0) {
        map.remove(streetBoundaryRef.current)
        streetBoundaryRef.current = []
      }
      return
    }

    const requestId = ++streetRequestIdRef.current

    const loadBoundary = async () => {
      const paths = await fetchStreetBoundaryFromGeoJson(selectedCustomer.streetName ?? "")
      if (requestId !== streetRequestIdRef.current || !mapRef.current || !window.AMap) return

      if (streetBoundaryRef.current.length > 0) {
        mapRef.current.remove(streetBoundaryRef.current)
        streetBoundaryRef.current = []
      }

      if (paths.length === 0) return

      const polygons = paths.map((path) => {
        return new window.AMap!.Polygon({
          path,
          strokeColor: "#c2410c",
          strokeWeight: 3,
          strokeOpacity: 0.9,
          fillColor: "#fb923c",
          fillOpacity: 0.2,
          zIndex: 15,
        })
      })
      streetBoundaryRef.current = polygons
      mapRef.current.add(polygons)
    }

    loadBoundary().catch(() => {
      if (!mapRef.current) return
      if (streetBoundaryRef.current.length > 0) {
        mapRef.current.remove(streetBoundaryRef.current)
        streetBoundaryRef.current = []
      }
    })
  }, [isMapReady, selectedCustomer])

  const handleDismiss = () => {
    setShowPopup(false)
    onDismissPopup()
  }

  return (
    <div className="relative size-full">
      <div ref={mapContainerRef} id="amap-container" className="size-full bg-muted" />

      {(!isMapReady || mapError) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted/80 px-4 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl border border-dashed border-primary/30 bg-card">
            <Navigation className="size-7 text-primary/50" />
          </div>
          <p className="text-sm font-semibold text-foreground/70">
            {mapError ? "地图暂不可用" : "地图加载中..."}
          </p>
          <p className="max-w-md text-xs text-muted-foreground">
            {mapError ?? `正在加载 ${TARGET_CITY} 地图资源，加载后即可查看客户分布与街道边界。`}
          </p>
        </div>
      )}

      {selectedCustomer && showPopup && (
        <>
          <div className="md:hidden absolute inset-x-0 bottom-0 z-20 animate-in slide-in-from-bottom duration-200">
            <div className="mx-3 mb-3 rounded-xl border border-border bg-card p-4 shadow-xl">
              <div className="mb-3 flex justify-center">
                <div className="h-1 w-8 rounded-full bg-muted-foreground/20" />
              </div>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex size-9 items-center justify-center rounded-lg"
                    style={{ backgroundColor: GRADE_COLORS[selectedCustomer.grade] }}
                  >
                    <MapPin
                      className="size-4"
                      style={{
                        color:
                          selectedCustomer.grade === "1A" ||
                          selectedCustomer.grade === "2A"
                            ? "#fff"
                            : "#3d2000",
                      }}
                    />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-card-foreground">
                      {selectedCustomer.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {GRADE_LABELS[selectedCustomer.grade]} · {selectedCustomer.channelType}
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleDismiss}
                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors active:bg-muted"
                  aria-label="关闭弹窗"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-muted px-3 py-2">
                  <p className="text-xs text-muted-foreground">等级</p>
                  <p
                    className="text-sm font-bold"
                    style={{ color: GRADE_COLORS[selectedCustomer.grade] }}
                  >
                    {selectedCustomer.grade}
                  </p>
                </div>
                <div className="rounded-lg bg-muted px-3 py-2">
                  <p className="text-xs text-muted-foreground">购买量</p>
                  <p className="text-sm font-bold text-card-foreground">
                    {selectedCustomer.quantity} 件
                  </p>
                </div>
              </div>
              <div className="mt-2 rounded-lg bg-muted px-3 py-2">
                <p className="text-xs text-muted-foreground">街道</p>
                <p className="text-xs text-card-foreground/75">
                  {selectedCustomer.streetName ?? "未识别（仅高亮已识别街道）"}
                </p>
              </div>
              {selectedCustomer.address && (
                <div className="mt-2 rounded-lg bg-muted px-3 py-2">
                  <p className="text-xs text-muted-foreground">地址</p>
                  <p className="text-xs text-card-foreground/75">{selectedCustomer.address}</p>
                </div>
              )}
            </div>
          </div>

          <div className="hidden md:block absolute left-1/2 top-1/2 z-20 w-80 -translate-x-1/2 -translate-y-1/2 animate-in fade-in zoom-in-95 duration-200">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xl">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <div
                    className="flex size-8 items-center justify-center rounded-lg"
                    style={{ backgroundColor: GRADE_COLORS[selectedCustomer.grade] }}
                  >
                    <MapPin
                      className="size-4"
                      style={{
                        color:
                          selectedCustomer.grade === "1A" ||
                          selectedCustomer.grade === "2A"
                            ? "#fff"
                            : "#3d2000",
                      }}
                    />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-card-foreground">
                      {selectedCustomer.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {GRADE_LABELS[selectedCustomer.grade]} · {selectedCustomer.channelType}
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleDismiss}
                  className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="关闭弹窗"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-muted px-3 py-2">
                  <p className="text-xs text-muted-foreground">等级</p>
                  <p
                    className="text-sm font-bold"
                    style={{ color: GRADE_COLORS[selectedCustomer.grade] }}
                  >
                    {selectedCustomer.grade}
                  </p>
                </div>
                <div className="rounded-lg bg-muted px-3 py-2">
                  <p className="text-xs text-muted-foreground">购买量</p>
                  <p className="text-sm font-bold text-card-foreground">
                    {selectedCustomer.quantity} 件
                  </p>
                </div>
              </div>
              <div className="mt-2 rounded-lg bg-muted px-3 py-2">
                <p className="text-xs text-muted-foreground">街道</p>
                <p className="text-xs text-card-foreground/75">
                  {selectedCustomer.streetName ?? "未识别（仅高亮已识别街道）"}
                </p>
              </div>
              {selectedCustomer.address && (
                <div className="mt-2 rounded-lg bg-muted px-3 py-2">
                  <p className="text-xs text-muted-foreground">地址</p>
                  <p className="text-xs text-card-foreground/75">{selectedCustomer.address}</p>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
