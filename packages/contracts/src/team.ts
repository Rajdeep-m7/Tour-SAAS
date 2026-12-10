import { z } from 'zod';
import { roleKeySchema } from './roles';

export const teamMemberSchema = z.object({
  /** The membership (the person's place in this agency). */
  id: z.string(),
  /** The person. Use this for "assigned to". */
  user_id: z.string(),
  role: roleKeySchema,
  status: z.enum(['active', 'invited', 'disabled']),
  phone: z.string().nullable(),
  name: z.string().nullable(),
});
export type TeamMemberDto = z.infer<typeof teamMemberSchema>;
