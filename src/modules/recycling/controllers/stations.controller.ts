import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RecyclingDocs } from '../recycling.docs.js';
import { listStationsQuerySchema, stationIdParamSchema, type ListStationsQuery } from '../schemas/recycling.schemas.js';
import { StationsService } from '../services/stations.service.js';

@ApiTags('Reciclaje')
@Controller('recycling/stations')
export class StationsController {
  constructor(private readonly stations: StationsService) {}

  @Get()
  @RecyclingDocs.listStations()
  list(@Query({ schema: listStationsQuerySchema }) query: ListStationsQuery) {
    return this.stations.list(query);
  }

  @Get(':id')
  @RecyclingDocs.getStation()
  get(@Param('id', { schema: stationIdParamSchema }) id: number) {
    return this.stations.get(id);
  }
}
