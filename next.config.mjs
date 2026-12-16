export default {
  env: {
    FORMS_ENABLED:
      process.env.SUPABASE_URL &&
      (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY)
        ? "yes"
        : "no",
  },
};
