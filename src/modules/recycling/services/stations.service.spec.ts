import { NotFoundException } from '@nestjs/common';
import { StationsService } from './stations.service.js';

const row = {
  id: 1, code: 'ST-001', name: 'El Labrador', zone: 'NORTE', address: 'a', latitude: '-0.1589200', longitude: '-78.4856100',
  status: 'ONLINE', fillPercentage: 25, acceptedMaterials: ['PET'], schedule: '06:00-22:00', createdAt: new Date(), distanceKm: 1.25,
};

describe('StationsService', () => {
  const repo = { list: vi.fn(), findById: vi.fn() };
  const service = new StationsService(repo as never);
  beforeEach(() => vi.resetAllMocks());

  it('maps numeric columns to numbers and hides internals', async () => {
    repo.list.mockResolvedValue([row]);
    const [dto] = await service.list({ lat: 1, lng: 2 });
    expect(repo.list).toHaveBeenCalledWith({ lat: 1, lng: 2 });
    expect(dto).toEqual({
      id: 1, code: 'ST-001', name: 'El Labrador', zone: 'NORTE', address: 'a', latitude: -0.15892, longitude: -78.48561,
      status: 'ONLINE', fillPercentage: 25, acceptedMaterials: ['PET'], schedule: '06:00-22:00', distanceKm: 1.25,
    });
  });

  it('get returns the station without distance, or 404', async () => {
    repo.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    expect((await service.get(1)).distanceKm).toBeNull();
    await expect(service.get(2)).rejects.toBeInstanceOf(NotFoundException);
  });
});
