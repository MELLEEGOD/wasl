import { z } from "zod";
export const zones = ["moreeb", "mezairaa", "qutuf", "tal", "hameem"] as const;
export const bilingual = z
  .object({ en: z.string().min(1), ar: z.string().min(1) })
  .strict();
export const producerSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    name: bilingual,
    category: z.enum(["dates", "honey", "craft", "youth"]),
    zone: z.enum(zones),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    story: bilingual,
    batch: z.string().min(1),
    harvest: z.string().min(1),
    phone: z.string().regex(/^971\d{9}$/),
    salt: z.string().min(16),
  })
  .strict();
export type Producer = z.infer<typeof producerSchema>;
export const digestSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const handshakeSchema = z
  .object({
    producerId: z.string().min(1).max(80),
    batchId: z.string().min(1).max(80),
    timeBucket: z.number().int().nonnegative(),
    signature: digestSchema,
  })
  .strict();
export type Handshake = z.infer<typeof handshakeSchema>;
export const certificateSchema = z
  .object({
    id: z.string().uuid(),
    producerId: z.string().min(1),
    batch: z.string().min(1),
    timestamp: z.string().datetime(),
    multiplier: z.number().min(1).max(3),
    zone: z.enum(zones),
    digest: digestSchema,
  })
  .strict();
export type Certificate = z.infer<typeof certificateSchema>;
export const trafficSchema = z
  .object({
    zone: z.enum(zones),
    visitors: z.number().int().min(0),
    capacity: z.number().int().positive(),
    multiplier: z.number().min(1).max(3),
    status: z.enum(["calm", "busy", "saturated"]),
  })
  .strict();
export const eventSchema = z
  .object({
    type: z.enum(["checkin", "reorder", "youth"]),
    producerId: z.string().min(1),
    zone: z.enum(zones),
    timestamp: z.string().datetime(),
    value: z.number().min(0).max(10000),
  })
  .strict();
export type LedgerEvent = z.infer<typeof eventSchema>;
export const passportSchema = z
  .object({
    certificates: z.array(certificateSchema).max(5000),
    events: z.array(eventSchema).max(20000),
    challenges: z.array(z.string().max(160)).max(5000),
  })
  .strict();
export type Passport = z.infer<typeof passportSchema>;
