import * as z from 'zod';

const MAX_ID_TOKEN_LENGTH = 8_192;

/** Only the token: everything about the person is read from it, after Google's signature is checked. */
export const googleSignInSchema = z.strictObject({
  idToken: z
    .string()
    .min(1)
    .max(MAX_ID_TOKEN_LENGTH)
    .describe('The ID token from Google Identity Services'),
});
export type GoogleSignInInput = z.infer<typeof googleSignInSchema>;

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  avatarUrl: z.string().nullable(),
});
export type UserDto = z.infer<typeof userSchema>;

export const authSessionSchema = z.object({
  accessToken: z
    .string()
    .describe('For the header "Authorization: Bearer". Keep it in memory only'),
  user: userSchema,
});
export type AuthSessionDto = z.infer<typeof authSessionSchema>;
