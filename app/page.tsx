"use client"

import { useState, useCallback, useEffect } from "react"
import { Menu } from "lucide-react"
import { CustomerSidebar } from "@/components/customer-sidebar"
import { MapContainer } from "@/components/map-container"
import { MapLegend } from "@/components/map-legend"
import { AddMarkerDialog } from "@/components/add-marker-dialog"
import { mockCustomers } from "@/lib/mock-data"
import { TARGET_CITY } from "@/lib/city-config"
import { useIsMobile } from "@/hooks/use-mobile"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import type { ChannelType, Customer, CustomerGrade } from "@/lib/types"

const STORAGE_KEY = "sales-map-customers-v1"
const VALID_GRADES: CustomerGrade[] = ["1A", "2A", "3A", "4A", "5A"]
const VALID_CHANNELS: ChannelType[] = ["餐饮", "商超", "门店"]

function normalizeCustomer(input: unknown): Customer | null {
  if (!input || typeof input !== "object") return null

  const raw = input as Partial<Customer>
  const grade = VALID_GRADES.includes(raw.grade as CustomerGrade)
    ? (raw.grade as CustomerGrade)
    : "5A"
  const channelType = VALID_CHANNELS.includes(raw.channelType as ChannelType)
    ? (raw.channelType as ChannelType)
    : "门店"
  const quantity = Number(raw.quantity)
  const lng = Number(raw.lng)
  const lat = Number(raw.lat)
  const name = typeof raw.name === "string" ? raw.name.trim() : ""
  const cityName =
    typeof raw.cityName === "string" && raw.cityName.trim()
      ? raw.cityName.trim()
      : typeof raw.address === "string" && raw.address.includes(TARGET_CITY)
        ? TARGET_CITY
        : ""
  const id =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  if (!name) return null
  if (!cityName) return null
  if (!Number.isFinite(quantity) || quantity < 0) return null
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null

  return {
    id,
    name,
    grade,
    quantity: Math.floor(quantity),
    channelType,
    lng,
    lat,
    cityName,
    districtName:
      typeof raw.districtName === "string" ? raw.districtName : undefined,
    streetName: typeof raw.streetName === "string" ? raw.streetName : undefined,
    adcode: typeof raw.adcode === "string" ? raw.adcode : undefined,
    address: typeof raw.address === "string" ? raw.address : undefined,
    poiId: typeof raw.poiId === "string" ? raw.poiId : undefined,
  }
}

function isInTargetCity(customer: Customer) {
  if (customer.cityName.includes(TARGET_CITY)) return true
  return customer.address?.includes(TARGET_CITY) ?? false
}

function getStoredCustomers() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return null
    const normalized = parsed
      .map((item) => normalizeCustomer(item))
      .filter((item): item is Customer => Boolean(item))
      .filter(isInTargetCity)
    return normalized.length > 0 ? normalized : null
  } catch {
    return null
  }
}

export default function DashboardPage() {
  const [customers, setCustomers] = useState<Customer[]>(
    mockCustomers.filter(isInTargetCity)
  )
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [storageReady, setStorageReady] = useState(false)
  const isMobile = useIsMobile()

  const handleSelectCustomer = useCallback(
    (customer: Customer) => {
      setSelectedCustomer(customer)
      if (isMobile) setSidebarOpen(false)
    },
    [isMobile]
  )

  const handleDismissPopup = useCallback(() => {
    setSelectedCustomer(null)
  }, [])

  const handleAddCustomer = useCallback((customer: Customer) => {
    setCustomers((prev) => [customer, ...prev])
    setSelectedCustomer(customer)
  }, [])

  useEffect(() => {
    const storedCustomers = getStoredCustomers()
    if (storedCustomers) setCustomers(storedCustomers)
    setStorageReady(true)
  }, [])

  useEffect(() => {
    if (!storageReady) return
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(customers))
  }, [customers, storageReady])

  return (
    <div className="flex h-dvh w-screen overflow-hidden bg-background">
      {/* Desktop Sidebar - hidden on mobile */}
      <div className="hidden md:block">
        <CustomerSidebar
          customers={customers}
          selectedCustomerId={selectedCustomer?.id ?? null}
          onSelectCustomer={handleSelectCustomer}
        />
      </div>

      {/* Mobile Sidebar - Sheet drawer */}
      {isMobile && (
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent
            side="left"
            className="w-[85vw] max-w-sm p-0 bg-sidebar border-sidebar-border"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>客户列表</SheetTitle>
            </SheetHeader>
            <CustomerSidebar
              customers={customers}
              selectedCustomerId={selectedCustomer?.id ?? null}
              onSelectCustomer={handleSelectCustomer}
            />
          </SheetContent>
        </Sheet>
      )}

      {/* Main Map Area */}
      <main className="relative flex-1 flex flex-col">
        {/* Mobile top bar */}
        <div className="flex md:hidden items-center gap-3 border-b border-border bg-card px-4 py-3">
          <button
            onClick={() => setSidebarOpen(true)}
            className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors active:bg-primary/20"
            aria-label="打开客户列表"
          >
            <Menu className="size-5" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-sm font-bold text-card-foreground truncate">
              酒厂销售地图 · {TARGET_CITY}
            </h1>
            <p className="text-xs text-muted-foreground">
              {customers.length} 个客户
            </p>
          </div>
          <AddMarkerDialog onAddCustomer={handleAddCustomer} variant="mobile-header" />
        </div>

        {/* Map area */}
        <div className="relative flex-1">
          <MapContainer
            customers={customers}
            selectedCustomer={selectedCustomer}
            onSelectCustomer={handleSelectCustomer}
            onDismissPopup={handleDismissPopup}
          />
          <MapLegend />
          {/* Desktop add button floating on map */}
          <div className="hidden md:block">
            <AddMarkerDialog onAddCustomer={handleAddCustomer} variant="desktop-float" />
          </div>
        </div>
      </main>
    </div>
  )
}
