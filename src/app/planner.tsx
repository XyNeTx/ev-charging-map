import { useCallback, useEffect, useState } from 'react'
import { z } from 'zod'
import candidatesJson from '../../data/candidates.json'
import openJson from '../../data/open-stations.json'
import osmJson from '../../data/osm-stations.json'
import stationPlacesJson from '../../data/station-places.json'
import stationsJson from '../../data/stations.json'
import vehiclesJson from '../../data/vehicles.json'
import { nearestArea, roughArea } from '../features/places/domain/area.ts'
import { osmPlacesFileSchema, placesFileSchema } from '../features/places/domain/schema.ts'
import { buildIndex, buildLandmarkIndex } from '../features/places/domain/search.ts'
import { geocode } from '../features/places/infrastructure/photon.ts'
import type { SearchElsewhere } from '../features/places/ui/place-search.tsx'
import { createNearFinder } from '../features/planning/application/near.ts'
import { createClimbFinder } from '../features/planning/application/route-climbs.ts'
import { vehicleSchema } from '../features/planning/domain/vehicle.ts'
import { TripScreen, type Places } from '../features/planning/ui/trip-screen.tsx'
import { createElevationFinder } from '../features/routing/infrastructure/open-meteo.ts'
import { createDistanceFinder, createRouteFinder } from '../features/routing/infrastructure/osrm.ts'
import { mergeStations, rejectedOsmIds, withPlaces } from '../features/stations/domain/merge.ts'
import { stationPlacesFileSchema } from '../features/stations/domain/place.ts'
import { candidateSchema, openFileSchema, osmFileSchema, stationSchema, type ClubFile } from '../features/stations/domain/schema.ts'
import { fetchClubStations } from '../features/stations/infrastructure/club-api.ts'
import { createLocator, locationGranted } from '../shared/browser/locate.ts'
import { operatorApps, services } from '../shared/config.ts'
import { createThrottle } from '../shared/http/throttle.ts'

const checked = z.array(stationSchema).parse(stationsJson)
const osm = osmFileSchema.parse(osmJson).stations
const rejected = rejectedOsmIds(z.array(candidateSchema).parse(candidatesJson))
const open = openFileSchema.parse(openJson).stations
const stationPlaces = stationPlacesFileSchema.parse(stationPlacesJson)
const allStations = (club?: ClubFile) => withPlaces(mergeStations(checked, osm, rejected, open, club), stationPlaces)
/** จุดที่มากับเว็บ ใช้ได้ทันทีและใช้ต่อได้เมื่อ API ล่ม */
const ownStations = allStations()
const vehicles = z.array(vehicleSchema).parse(vehiclesJson)
/** OSRM ให้ไม่เกิน 1 ครั้งต่อวินาทีรวมทุกงาน */
const osrm = { baseUrl: services.osrmBaseUrl, wait: createThrottle(1000) }
const findElevations = createElevationFinder({ baseUrl: services.elevationUrl })
const { find } = createRouteFinder(osrm)
const findClimbs = createClimbFinder(findElevations)
/** แยกตัวหาเส้นทางจากของทริป การดูจุดใกล้ฉันจึงไม่ยกเลิกทริปที่กำลังหาอยู่ */
const nearby = { findNear: createNearFinder(createDistanceFinder(osrm)), findRoutes: createRouteFinder(osrm).find, findClimbs: createClimbFinder(findElevations, 100) }
const locate = createLocator()
const searchElsewhere: SearchElsewhere = (text, signal) => geocode(text, { baseUrl: services.geocoderUrl, signal })

let places: Promise<Places> | null = null

async function importPlaces(): Promise<Places> {
  const [admin, landmarks] = await Promise.all([import('../../data/places.json'), import('../../data/osm-places.json')])
  const file = placesFileSchema.parse(admin.default)
  return {
    index: [...buildIndex(file), ...buildLandmarkIndex(osmPlacesFileSchema.parse(landmarks.default))],
    towns: file.places.filter((p) => p[3] === 'province').map(([name, , , , lat, lng]) => ({ name, at: [lng, lat] })),
    areaOf: (at) => {
      const { district, province } = nearestArea(file, at)
      return roughArea(district, province)
    },
  }
}

/** ไฟล์ใหญ่ โหลดเมื่อใช้ครั้งแรก พลาดแล้วลองใหม่ได้ */
async function loadPlaces(): Promise<Places> {
  places ??= importPlaces()
  try {
    return await places
  } catch (error) {
    places = null
    throw error
  }
}

export default function Planner() {
  const [stations, setStations] = useState(ownStations)
  const [failed, setFailed] = useState(false)
  const load = useCallback((signal: AbortSignal) => {
    fetchClubStations(new URL('/api/stations', window.location.origin), signal).then(
      (club) => {
        if (!signal.aborted) setStations(allStations(club))
      },
      () => {
        if (!signal.aborted) setFailed(true)
      },
    )
  }, [])
  useEffect(() => {
    const stop = new AbortController()
    load(stop.signal)
    return () => stop.abort()
  }, [load])
  const retry = () => {
    setFailed(false)
    load(new AbortController().signal)
  }
  return <TripScreen findRoutes={find} findClimbs={findClimbs} nearby={nearby} searchElsewhere={searchElsewhere} locate={locate} locationGranted={locationGranted} loadPlaces={loadPlaces} stations={stations} onRetryStations={failed ? retry : null} vehicles={vehicles} operatorApps={operatorApps} mapStyleUrl={services.mapStyleUrl} reportUrl={services.reportUrl} />
}
