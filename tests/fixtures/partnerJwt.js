export function partnerJwt(role = 'ORGANIZER', sub = '11111111-1111-4111-8111-111111111111', exp = Date.now() / 1000 + 3600) {
  return `header.${btoa(JSON.stringify({ sub, role, exp }))}.signature`
}
