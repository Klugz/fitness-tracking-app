import { z } from "zod";
import { dataSchema } from "./model";

// Leave headroom for the response envelope on function hosts.
export const maxSyncBytes = 3_500_000;

export const uploadSchema = z.strictObject({
  revision: z.int().min(0).max(2_147_483_646),
  changeId: z.uuid().toLowerCase(),
  payload: dataSchema,
});
export type Upload = z.infer<typeof uploadSchema>;

export const copySchema = z.union([
  z.object({
    revision: z.literal(0),
    changeId: z.null(),
    updatedAt: z.null(),
    payload: z.null(),
  }),
  z.object({
    revision: z.int().positive(),
    changeId: z.uuid(),
    updatedAt: z.iso.datetime(),
    payload: dataSchema,
  }),
]);
export type CloudCopy = z.infer<typeof copySchema>;
