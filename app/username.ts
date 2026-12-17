export const usernameHint =
  "Use 3–30 letters, numbers or single hyphens. Start with a letter.";
export function usernameIssue(name: string) {
  if (
    name.length < 3 ||
    name.length > 30 ||
    !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)
  )
    return usernameHint;
  if (/(?:\d\D*){7}/.test(name))
    return "Keep phone numbers out of your username.";
  if (
    /^(admin|administrator|support|moderator|ptc|prayagraj-tech-community)$/.test(
      name,
    )
  )
    return "This username is reserved.";
  return "";
}
