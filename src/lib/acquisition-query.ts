import { queryOptions } from '@tanstack/react-query';
import { getAcquisitionWorkspace } from './acquisition.functions';
export const acquisitionWorkspaceOptions = queryOptions({
  queryKey: ['acquisition-workspace'],
  queryFn: () => getAcquisitionWorkspace(),
  staleTime: 15000,
});
