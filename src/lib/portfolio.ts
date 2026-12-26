import { z } from "zod";

const text = z.string();
const strings = z.array(text);
const item = z.looseObject({ id: text });

export const portfolioSchema = z.object({
  profile: z.looseObject({
    name: text.trim().min(1), title: text, location: text, email: text,
    phone: text, github: text, linkedin: text, about: text,
    education: z.array(item.extend({
      institution: text, type: text, year: text, color: text, areaOfStudy: text.optional(),
    })),
  }),
  projects: z.array(item.extend({
    title: text, description: text, architecture: text, techStack: strings,
    method: text, endpoint: text, status: text, githubUrl: text.optional(),
    demoUrl: text.optional(), type: text.optional(),
  })),
  skills: z.array(item.extend({ name: text, category: text, level: text.optional() })),
  experience: z.array(item.extend({
    timestamp: text, organization: text, role: text, breakdown: strings,
  })),
  volunteer: z.array(item.extend({
    organization: text, shortName: text.optional(), color: text.optional(),
    hub: z.enum(["uplink", "lab", "commons", "hall"]).optional(),
    roles: z.array(z.looseObject({ title: text, period: text.optional() })).optional(),
    highlights: strings.optional(),
  })).optional(),
});

export type Portfolio = z.infer<typeof portfolioSchema>;
