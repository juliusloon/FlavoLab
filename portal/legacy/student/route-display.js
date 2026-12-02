// Display-only mapping for the archived three-paper IDs. Storage IDs remain unchanged.
export const legacyRouteCode=id=>({R1:'R3',R2:'R4',R3:'R3 拓展'}[id]||id)
export const legacyRouteText=text=>String(text??'').replace(/\bR[123]\b/g,id=>legacyRouteCode(id))
