import { z } from 'zod';

const emailField = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Invalid email format')
  .max(100, 'Email must be at most 100 characters');

const optionalRecoveryEmail = z
  .string()
  .trim()
  .toLowerCase()
  .email('Invalid recovery email format')
  .max(100, 'Recovery email must be at most 100 characters')
  .optional()
  .nullable()
  .or(z.literal('').transform(() => null));

const passwordField = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters');

export const registerSchema = z.object({
  first_name: z
    .string({ required_error: 'First name is required' })
    .trim()
    .min(2, 'First name must be at least 2 characters')
    .max(50, 'First name must be at most 50 characters'),
  last_name: z
    .string({ required_error: 'Last name is required' })
    .trim()
    .min(2, 'Last name must be at least 2 characters')
    .max(50, 'Last name must be at most 50 characters'),
  email: emailField,
  password: passwordField,
  recovery_email: optionalRecoveryEmail,
  RIF: z
    .string({ required_error: 'RIF is required' })
    .trim()
    .min(3, 'RIF must be at least 3 characters')
    .max(20, 'RIF must be at most 20 characters'),
  id_card: z
    .string({ required_error: 'ID card is required' })
    .trim()
    .min(5, 'ID card must be at least 5 characters')
    .max(20, 'ID card must be at most 20 characters'),
  address: z
    .string({ required_error: 'Address is required' })
    .trim()
    .min(5, 'Address must be at least 5 characters')
    .max(70, 'Address must be at most 70 characters'),
});

export const loginSchema = z.object({
  email: emailField,
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required')
    .max(72, 'Password must be at most 72 characters'),
});

export const recoverPasswordSchema = z.object({
  email: emailField,
});

export const createStaffSchema = z.object({
  first_name: z
    .string({ required_error: 'First name is required' })
    .trim()
    .min(2, 'First name must be at least 2 characters')
    .max(50, 'First name must be at most 50 characters'),
  last_name: z
    .string({ required_error: 'Last name is required' })
    .trim()
    .min(2, 'Last name must be at least 2 characters')
    .max(50, 'Last name must be at most 50 characters'),
  email: emailField,
  password: passwordField,
  recovery_email: optionalRecoveryEmail,
  role: z.enum(['administrador', 'vendedor'], {
    message: 'Role must be either administrador or vendedor',
  }),
  id_card: z
    .string({ required_error: 'ID card is required' })
    .trim()
    .min(5, 'ID card must be at least 5 characters')
    .max(20, 'ID card must be at most 20 characters'),
  address: z
    .string({ required_error: 'Address is required' })
    .trim()
    .min(5, 'Address must be at least 5 characters')
    .max(70, 'Address must be at most 70 characters'),
});

export const updateMeSchema = z
  .object({
    first_name: z
      .string()
      .trim()
      .min(2, 'First name must be at least 2 characters')
      .max(50, 'First name must be at most 50 characters')
      .optional(),
    last_name: z
      .string()
      .trim()
      .min(2, 'Last name must be at least 2 characters')
      .max(50, 'Last name must be at most 50 characters')
      .optional(),
    recovery_email: optionalRecoveryEmail,
    address: z
      .string()
      .trim()
      .min(5, 'Address must be at least 5 characters')
      .max(70, 'Address must be at most 70 characters')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update profile',
  });
