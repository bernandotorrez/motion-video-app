import { z } from 'zod';

const HexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const BrandKit = z.strictObject({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  palette: z.strictObject({
    primary: HexColor,
    secondary: HexColor,
    background: HexColor,
    text: HexColor,
    accent: HexColor,
  }),
  fonts: z.strictObject({
    display: z.string().min(1).max(120).default('"Plus Jakarta Sans", sans-serif'),
    body: z.string().min(1).max(120).default('"Plus Jakarta Sans", sans-serif'),
  }),
  logoAssetPath: z.string().max(300).optional(),
  toneOfVoice: z.string().max(400).default(''),
  introTagline: z.string().max(200).optional(),
  outroCta: z.string().max(200).optional(),
  isDefault: z.boolean().default(false),
  createdAt: z.string().optional(),
});

export type BrandKitData = z.infer<typeof BrandKit>;
export type SaveBrandKitInput = z.input<typeof BrandKit>;
