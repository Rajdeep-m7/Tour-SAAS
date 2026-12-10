'use client';

import { useQuery } from '@tanstack/react-query';
import type { ActivityDto, DestinationDto, HotelDto, RouteDto, VehicleDto } from '@toursaas/contracts';
import { apiAll } from './api';

const usePick = <T,>(kind: string, extra = '', enabled = true) =>
  useQuery({
    queryKey: ['catalogue', kind, 'pick', extra],
    queryFn: () => apiAll<T>(`/catalogue/${kind}?active=true${extra}`),
    enabled,
    staleTime: 30_000,
  });

/** Active catalogue items for pickers. Hotels, routes and activities are for one destination. */
export const usePickDestinations = () => usePick<DestinationDto>('destinations');
export const usePickVehicles = () => usePick<VehicleDto>('vehicles');
export const usePickHotels = (destinationId: string) => usePick<HotelDto>('hotels', `&destination_id=${destinationId}`, !!destinationId);
export const usePickRoutes = (destinationId: string) => usePick<RouteDto>('routes', `&destination_id=${destinationId}`, !!destinationId);
export const usePickActivities = (destinationId: string) => usePick<ActivityDto>('activities', `&destination_id=${destinationId}`, !!destinationId);
