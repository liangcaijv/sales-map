"use client"

import { useState } from "react"
import { Search, MapPin, Wine } from "lucide-react"
import { TARGET_CITY } from "@/lib/city-config"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Customer, CustomerGrade } from "@/lib/types"
import { CHANNEL_LABELS, GRADE_COLORS } from "@/lib/types"
import { cn } from "@/lib/utils"

interface CustomerSidebarProps {
  customers: Customer[]
  selectedCustomerId: string | null
  onSelectCustomer: (customer: Customer) => void
}

function GradeBadge({ grade }: { grade: CustomerGrade }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded px-1.5 py-0.5 text-xs font-bold tracking-wide"
      style={{
        backgroundColor: GRADE_COLORS[grade],
        color: grade === "1A" || grade === "2A" ? "#fff" : "#3d2000",
      }}
    >
      {grade}
    </span>
  )
}

function ChannelBadge({ channelType }: Pick<Customer, "channelType">) {
  return (
    <span className="inline-flex items-center justify-center rounded bg-sidebar-primary/20 px-1.5 py-0.5 text-[11px] font-semibold text-sidebar-primary">
      {CHANNEL_LABELS[channelType]}
    </span>
  )
}

export function CustomerSidebar({
  customers,
  selectedCustomerId,
  onSelectCustomer,
}: CustomerSidebarProps) {
  const [search, setSearch] = useState("")

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.grade.toLowerCase().includes(search.toLowerCase()) ||
      c.channelType.includes(search) ||
      (c.streetName?.includes(search) ?? false) ||
      (c.address?.toLowerCase().includes(search.toLowerCase()) ?? false)
  )

  const totalQuantity = customers.reduce((sum, c) => sum + c.quantity, 0)

  return (
    <aside className="flex h-full w-full md:w-80 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-sidebar-border px-4 py-4 md:px-5 md:py-5">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent">
          <Wine className="size-5 text-sidebar-primary" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-bold tracking-tight text-sidebar-foreground truncate">
            酒厂销售地图
          </h1>
          <p className="text-xs text-sidebar-foreground/60">{TARGET_CITY} 客户管理</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2 border-b border-sidebar-border px-4 py-3 md:gap-3 md:px-5 md:py-4">
        <div className="rounded-lg bg-sidebar-accent px-3 py-2">
          <p className="text-xs text-sidebar-foreground/60">客户总数</p>
          <p className="text-lg font-bold text-sidebar-primary">
            {customers.length}
          </p>
        </div>
        <div className="rounded-lg bg-sidebar-accent px-3 py-2">
          <p className="text-xs text-sidebar-foreground/60">总购买量</p>
          <p className="text-lg font-bold text-sidebar-primary">
            {totalQuantity.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="px-3 py-3 md:px-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-sidebar-foreground/40" />
          <Input
            placeholder="搜索客户名称、等级、渠道、街道或地址..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 border-sidebar-border bg-sidebar-accent pl-9 text-sm text-sidebar-foreground placeholder:text-sidebar-foreground/40 focus-visible:border-sidebar-primary focus-visible:ring-sidebar-ring/30"
          />
        </div>
      </div>

      {/* Customer List Header */}
      <div className="px-3 pb-2 md:px-4">
        <p className="text-xs font-medium uppercase tracking-wider text-sidebar-foreground/50">
          客户列表 ({filteredCustomers.length})
        </p>
      </div>

      {/* Customer List */}
      <ScrollArea className="flex-1 px-2 md:px-3">
        <div className="flex flex-col gap-1 pb-4">
          {filteredCustomers.map((customer) => (
            <button
              key={customer.id}
              onClick={() => onSelectCustomer(customer)}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 md:py-3 text-left transition-colors",
                selectedCustomerId === customer.id
                  ? "bg-sidebar-primary/20 text-sidebar-foreground"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground active:bg-sidebar-accent"
              )}
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-accent">
                <MapPin className="size-4 text-sidebar-primary" />
              </div>
              <div className="flex flex-1 flex-col gap-0.5 overflow-hidden">
                <span className="truncate text-sm font-medium">
                  {customer.name}
                </span>
                <div className="flex items-center gap-2">
                  <GradeBadge grade={customer.grade} />
                  <ChannelBadge channelType={customer.channelType} />
                  <span className="text-xs text-sidebar-foreground/50">
                    {customer.quantity} 件
                  </span>
                </div>
                {customer.address && (
                  <span className="truncate text-[11px] text-sidebar-foreground/45">
                    {customer.address}
                  </span>
                )}
                {(customer.districtName || customer.streetName) && (
                  <span className="truncate text-[11px] text-sidebar-foreground/45">
                    {[customer.districtName, customer.streetName].filter(Boolean).join(" · ")}
                  </span>
                )}
              </div>
            </button>
          ))}
          {filteredCustomers.length === 0 && (
            <div className="flex flex-col items-center justify-center py-10 text-sidebar-foreground/40">
              <Search className="mb-2 size-8" />
              <p className="text-sm">未找到匹配的客户</p>
            </div>
          )}
        </div>
      </ScrollArea>
    </aside>
  )
}
