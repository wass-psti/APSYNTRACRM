// Historical catalog fixtures align the production state at this fixed checkpoint.
// Later registered migrations must replay after both fixtures, not invalidate them.
export function isCatalogFixtureOrderValid(versions, membershipFixture, routineFixture) {
  const baseline = '20261203100000';
  if (!versions.includes(baseline)) return false;
  if (membershipFixture <= baseline || routineFixture <= membershipFixture) return false;
  return !versions.some(version => version > baseline && version <= routineFixture);
}
