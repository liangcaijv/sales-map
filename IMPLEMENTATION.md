# 街道边界高亮实现细节

## 问题背景

高德地图 API（Web Service REST API 和 JS SDK DistrictSearch）均不提供街道/乡镇级别的边界 polyline 数据，只有区级及以上才有。因此原有的 `fetchStreetBoundary` 和 `fetchStreetBoundaryBySdk` 两条路径均无法获取街道边界。

## 解决方案

使用本地静态 GeoJSON 文件存储街道边界数据，选中客户时直接从本地文件匹配，无需网络请求。

## 数据生成流程

脚本：`/tmp/gen_streets.py`

**Step 1：获取街道中心点**

调用高德 REST API `v3/config/district`，对成都市 6 个区（锦江、青羊、金牛、武侯、成华、郫都）分别查询 `subdistrict=1`，获取各区下所有街道/镇的名称和中心坐标，共 73 个街道。

**Step 2：获取区级边界**

同一 API 以 `extensions=all` 查询各区，获取精确的区级 polyline 边界字符串，用于后续裁剪。

**Step 3：生成 Voronoi 边界**

以各街道中心点为种子，在每个区内生成 Voronoi 图（泰森多边形）：
- 使用 `scipy.spatial.Voronoi` 计算 Voronoi 区域
- 将无限延伸的 Voronoi 边界延伸到区域外部（添加 8 个边界辅助点）
- 用 `shapely` 将每个 Voronoi 多边形裁剪到对应区的精确边界内
- 简化坐标精度（`simplify(0.0005)`）以减小文件体积

**Step 4：输出 GeoJSON**

生成标准 GeoJSON FeatureCollection，每个 Feature 包含：
- `properties.name`：街道名称
- `properties.district`：所属区名称
- `geometry`：Polygon 或 MultiPolygon

输出文件：`public/chengdu-streets.geojson`，约 47KB，73 个 Feature。

## 坐标系

高德 API 返回的坐标为 GCJ-02（火星坐标系），与高德地图 JS SDK 直接兼容，无需转换。

## 前端集成

文件：`components/map-container.tsx`

```
loadStreetGeoJson()          // 首次加载后缓存到模块变量
fetchStreetBoundaryFromGeoJson(streetName)  // 按名称匹配 Feature
```

匹配逻辑：去掉"街道/镇/乡/办事处"后缀后做包含匹配，兼容名称差异。

选中客户时触发 `useEffect`，调用上述函数获取路径，用 `AMap.Polygon` 绘制橙色高亮边界（`strokeColor: #c2410c`，`fillColor: #fb923c`）。

## 数据覆盖范围

| 区 | 街道数 |
|---|---|
| 锦江区 | 11 |
| 青羊区 | 12 |
| 金牛区 | 13 |
| 武侯区 | 15 |
| 成华区 | 11 |
| 郫都区 | 11 |
| **合计** | **73** |

## 局限性

- 边界为 Voronoi 近似，非真实行政边界，视觉上合理但不精确
- 仅覆盖上述 6 个区，其他区（如高新区、天府新区等）的客户无法高亮街道边界
- 如需精确边界，需接入天地图 API（需单独申请 key）或购买商业数据
