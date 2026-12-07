import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { STATUSES } from './site';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    date: z.coerce.date(),
    /** Shown as a coloured status light on the log entry. */
    status: z.enum(STATUSES).default('in-progress'),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = { posts };
