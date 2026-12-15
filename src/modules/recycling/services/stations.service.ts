import { Injectable, NotFoundException } from '@nestjs/common';
import type { ListStationsQuery } from '../schemas/recycling.schemas.js';
import { StationsRepository, type StationWithDistance } from '../repositories/stations.repository.js';

function toDto(s: StationWithDistance) {
  return {
    id: s.id,
    code: s.code,
    name: s.name,
    zone: s.zone,
    address: s.address,
    latitude: Number(s.latitude),
    longitude: Number(s.longitude),
    status: s.status,
    fillPercentage: s.fillPercentage,
    acceptedMaterials: s.acceptedMaterials,
    schedule: s.schedule,
    distanceKm: s.distanceKm,
  };
}

@Injectable()
export class StationsService {
  constructor(private readonly stations: StationsRepository) {}

  async list(query: ListStationsQuery) {
    const { radius_km: radiusKm, ...filter } = query;
    const rows = await this.stations.list({ ...filter, radiusKm });
    return rows.map(toDto);
  }

  async get(id: number) {
    const station = await this.stations.findById(id);
    if (!station) throw new NotFoundException('Station not found');
    return toDto({ ...station, distanceKm: null });
  }
}
