import { z } from 'zod';
import { roleKeySchema } from './roles';

export const teamMemberSchema = z.object({
  id: z.string(),
  role: roleKeySchema,
  status: z.enum(['active', 'invited', 'disabled']),
  phone: z.string().nullable(),
  name: z.string().nullable(),
});
export type TeamMemberDto = z.infer<typeof teamMemberSchema>;
