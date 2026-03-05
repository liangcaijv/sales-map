"use client"

import { useMemo, useRef, useState } from "react"
import { Loader2, MapPinned, Plus, Search } from "lucide-react"
import { getAmapJsKey } from "@/lib/amap-loader"
import { reverseGeocode, searchAmapPois, type AmapPoiOption } from "@/lib/amap-poi"
import { TARGET_CITY } from "@/lib/city-config"
import type { ChannelType, Customer, CustomerGrade } from "@/lib/types"
import { GRADE_COLORS } from "@/lib/types"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface AddMarkerDialogProps {
  onAddCustomer: (customer: Customer) => void
  variant?: "desktop-float" | "mobile-header"
}

const grades: CustomerGrade[] = ["1A", "2A", "3A", "4A", "5A"]
const channelTypes: ChannelType[] = ["餐饮", "商超", "门店"]

function buildCustomer(
  poi: AmapPoiOption,
  grade: CustomerGrade,
  quantity: number,
  channelType: ChannelType,
  geoInfo: {
    cityName: string
    districtName?: string
    streetName?: string
    adcode?: string
    formattedAddress?: string
  }
): Customer {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: poi.name,
    grade,
    quantity,
    channelType,
    lng: poi.lng,
    lat: poi.lat,
    cityName: geoInfo.cityName,
    districtName: geoInfo.districtName,
    streetName: geoInfo.streetName,
    adcode: geoInfo.adcode,
    address: geoInfo.formattedAddress || poi.address,
    poiId: poi.id,
  }
}

export function AddMarkerDialog({
  onAddCustomer,
  variant = "desktop-float",
}: AddMarkerDialogProps) {
  const hasAmapSearchKey = Boolean(
    getAmapJsKey() || (process.env.NEXT_PUBLIC_AMAP_WEB_SERVICE_KEY ?? "").trim()
  )
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState("")
  const [results, setResults] = useState<AmapPoiOption[]>([])
  const [selectedPoiId, setSelectedPoiId] = useState<string | null>(null)
  const [grade, setGrade] = useState<CustomerGrade>("3A")
  const [channelType, setChannelType] = useState<ChannelType>("门店")
  const [quantity, setQuantity] = useState("")
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const requestIdRef = useRef(0)

  const selectedPoi = useMemo(
    () => results.find((item) => item.id === selectedPoiId) ?? null,
    [results, selectedPoiId]
  )

  const resetForm = () => {
    setKeyword("")
    setResults([])
    setSelectedPoiId(null)
    setGrade("3A")
    setChannelType("门店")
    setQuantity("")
    setSearchError(null)
    setSubmitError(null)
  }

  const handleSearch = async () => {
    const cleanKeyword = keyword.trim()
    if (!cleanKeyword) return

    const requestId = ++requestIdRef.current
    setSearching(true)
    setSearchError(null)

    try {
      const pois = await searchAmapPois(cleanKeyword, TARGET_CITY)
      if (requestId !== requestIdRef.current) return
      setResults(pois)
      setSelectedPoiId(pois[0]?.id ?? null)
      if (pois.length === 0) {
        setSearchError("未找到匹配门店，请尝试更换关键词。")
      }
    } catch (error: unknown) {
      if (requestId !== requestIdRef.current) return
      const message = error instanceof Error ? error.message : "位置搜索失败"
      setSearchError(message)
      setResults([])
      setSelectedPoiId(null)
    } finally {
      if (requestId === requestIdRef.current) setSearching(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    if (!selectedPoi) {
      setSubmitError("请先通过高德搜索并选择一个门店或位置。")
      return
    }

    const parsedQuantity = Number.parseInt(quantity, 10)
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setSubmitError("购买件数必须大于 0。")
      return
    }

    try {
      setSubmitting(true)
      const geoInfo =
        (await reverseGeocode(selectedPoi.lng, selectedPoi.lat)) ??
        ({
          cityName: TARGET_CITY,
          formattedAddress: selectedPoi.address,
        } as const)

      if (!geoInfo.cityName.includes(TARGET_CITY)) {
        setSubmitError(`仅支持添加 ${TARGET_CITY} 内的客户点位。`)
        return
      }

      onAddCustomer(buildCustomer(selectedPoi, grade, parsedQuantity, channelType, geoInfo))
      setOpen(false)
      resetForm()
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "逆地理编码失败"
      setSubmitError(message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen) resetForm()
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {variant === "desktop-float" ? (
          <Button className="absolute right-4 top-4 z-10 gap-2 rounded-xl bg-primary px-4 py-2.5 text-primary-foreground shadow-lg transition-all hover:bg-primary/90 hover:shadow-xl">
            <Plus className="size-4" />
            <span>添加标记</span>
          </Button>
        ) : (
          <button
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-colors active:bg-primary/90"
            aria-label="添加客户标记"
          >
            <Plus className="size-5" />
          </button>
        )}
      </DialogTrigger>

      <DialogContent className="mx-auto w-[calc(100vw-2rem)] max-w-xl rounded-xl sm:w-full">
        <DialogHeader>
          <DialogTitle className="text-card-foreground">添加新客户标记</DialogTitle>
          <DialogDescription>
            先用高德检索门店或位置，再补充等级、渠道和购买数量。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-1">
          <div className="flex flex-col gap-2">
            <Label htmlFor="poi-keyword" className="text-sm font-medium text-card-foreground">
              门店/位置搜索（{TARGET_CITY}）
            </Label>
            <div className="flex gap-2">
              <Input
                id="poi-keyword"
                placeholder="例如：万达广场、海底捞、门店地址"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    void handleSearch()
                  }
                }}
                className="h-10"
              />
              <Button
                type="button"
                onClick={() => void handleSearch()}
                disabled={searching || submitting || !keyword.trim() || !hasAmapSearchKey}
                className="h-10 shrink-0 gap-1.5"
              >
                {searching ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Search className="size-4" />
                )}
                搜索
              </Button>
            </div>
            {!hasAmapSearchKey && (
              <p className="text-xs text-destructive">
                未配置 `NEXT_PUBLIC_AMAP_KEY` 或 `NEXT_PUBLIC_AMAP_WEB_SERVICE_KEY`，无法进行位置检索。
              </p>
            )}
            {searchError && <p className="text-xs text-destructive">{searchError}</p>}
          </div>

          <div className="max-h-44 overflow-y-auto rounded-lg border border-border bg-muted/30 p-1">
            {results.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-muted-foreground">
                先输入关键词进行门店搜索
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                {results.map((poi) => (
                  <button
                    key={poi.id}
                    type="button"
                    onClick={() => setSelectedPoiId(poi.id)}
                    className={`rounded-md border px-3 py-2 text-left transition-colors ${
                      selectedPoiId === poi.id
                        ? "border-primary bg-primary/10"
                        : "border-transparent bg-background hover:border-border"
                    }`}
                  >
                    <p className="text-sm font-medium text-card-foreground">{poi.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{poi.address}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedPoi && (
            <div className="rounded-lg border border-border bg-card px-3 py-2">
              <div className="flex items-start gap-2">
                <MapPinned className="mt-0.5 size-4 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-card-foreground">
                    {selectedPoi.name}
                  </p>
                  <p className="text-xs text-muted-foreground">{selectedPoi.address}</p>
                  <p className="mt-1 text-xs font-mono text-muted-foreground">
                    {selectedPoi.lng.toFixed(5)}, {selectedPoi.lat.toFixed(5)}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="customer-grade" className="text-sm font-medium text-card-foreground">
                客户等级
              </Label>
              <Select value={grade} onValueChange={(v) => setGrade(v as CustomerGrade)}>
                <SelectTrigger id="customer-grade" className="h-10 w-full">
                  <SelectValue placeholder="选择等级" />
                </SelectTrigger>
                <SelectContent>
                  {grades.map((g) => (
                    <SelectItem key={g} value={g}>
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block size-2.5 rounded-sm"
                          style={{ backgroundColor: GRADE_COLORS[g] }}
                        />
                        <span>{g} 级</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="customer-channel" className="text-sm font-medium text-card-foreground">
                渠道类型
              </Label>
              <Select value={channelType} onValueChange={(v) => setChannelType(v as ChannelType)}>
                <SelectTrigger id="customer-channel" className="h-10 w-full">
                  <SelectValue placeholder="选择渠道类型" />
                </SelectTrigger>
                <SelectContent>
                  {channelTypes.map((channel) => (
                    <SelectItem key={channel} value={channel}>
                      {channel}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="customer-quantity" className="text-sm font-medium text-card-foreground">
              购买件数
            </Label>
            <Input
              id="customer-quantity"
              type="number"
              placeholder="请输入购买件数"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              min="1"
              required
              className="h-10"
            />
          </div>

          {submitError && <p className="text-xs text-destructive">{submitError}</p>}

          <DialogFooter className="flex-col-reverse gap-2 pt-1 sm:flex-row">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="w-full sm:w-auto">
              取消
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90 sm:w-auto"
            >
              {submitting ? "提交中..." : "确认添加"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
