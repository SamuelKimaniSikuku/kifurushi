import { z } from 'zod';

export const platformReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(300),
  featureConsent: z.boolean(),
});
export type PlatformReviewInput = z.infer<typeof platformReviewSchema>;
export type PlatformReview = {
  user_id: string; rating: number; comment: string; feature_consent: boolean;
  created_at: string; updated_at: string;
};
export const platformReviewUrl = 'https://www.kifurushiapp.com/review';
