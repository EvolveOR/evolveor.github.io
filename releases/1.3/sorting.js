/* Compare precomputed exact-ratio ranks, preserving very small improvements. */
(function (root) {
  const families = ["miplib", "cvrp", "jsp", "minlp"];
  function gainOrder(a, b, key) {
    const x = a[key]?.rank ?? Infinity, y = b[key]?.rank ?? Infinity;
    return x === y ? 0 : x < y ? -1 : 1;
  }
  function breakthroughTier(row) {
    if (row.publicRelation === "ahead") return 0;
    if (row.publicRelation === "equal") return 1;
    if (row.packageRelation === "ahead") return 2;
    return row.formal == null ? 4 : 3;
  }
  function listingTier(row) {
    const listing = row.miplibCollection;
    if (!listing?.collected) return 3;
    if (listing.current_best) return 0;
    if (listing.top_three) return 1;
    return 2;
  }
  function statusTier(row, progress) {
    const status = row.family === "miplib" && progress?.[row.name]?.status;
    return status === "optimal" ? 0 : status === "infeasible" ? 1 : 2;
  }
  function compare(a, b, family = "all", ranking = "public", progress) {
    let order = statusTier(a, progress) - statusTier(b, progress);
    if (order) return order;
    if (family === "miplib") {
      const tier = breakthroughTier(a);
      order = tier - breakthroughTier(b) || listingTier(a) - listingTier(b);
      if (order) return order;
      // Public matches have zero public gain; rank these and package-only
      // breakthroughs by package gain, as shown beside their objectives.
      order = gainOrder(a, b, tier === 0 ? "publicGain" : "packageGain");
    } else {
      order = gainOrder(a, b, family !== "all" && ranking === "package" ? "packageGain" : "publicGain");
    }
    return order || families.indexOf(a.family) - families.indexOf(b.family)
      || a.name.localeCompare(b.name, "en", { numeric: true });
  }
  const api = { compare, breakthroughTier, listingTier };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CatalogOrder = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
