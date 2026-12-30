import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createReactHostAdapter } from "../../../react/host/create-react-host-adapter.js";
import { ExecutiveDashboard } from "./ExecutiveDashboard";
import { FundTrackerReactRegistry } from "./Registry";
import { RegistryFilters } from "./RegistryFilters";
import { FundTrackerReactDetail } from "./Detail";
import { FundTrackerInlineLiquidation } from "./InlineLiquidation";
import { FundTrackerReactManual } from "./Manual";
import { FundTrackerReactOpexAnalytics } from "./OpexAnalytics";
import { FundTrackerReactOverview } from "./Overview";

const mount = createReactHostAdapter({ createElement, createRoot, flushSync });

export function mountFundTrackerReactExecutiveDashboard(
  container: HTMLElement,
  props: Parameters<typeof ExecutiveDashboard>[0],
) {
  return mount(container, ExecutiveDashboard, props);
}

export function mountFundTrackerReactRegistry(
  container: HTMLElement,
  props: Parameters<typeof FundTrackerReactRegistry>[0],
) {
  return mount(container, FundTrackerReactRegistry, props);
}

export function mountFundTrackerReactFilters(
  container: HTMLElement,
  props: Parameters<typeof RegistryFilters>[0],
) {
  return mount(container, RegistryFilters, props);
}

export function mountFundTrackerReactDetail(
  container: HTMLElement,
  props: Parameters<typeof FundTrackerReactDetail>[0],
) {
  return mount(container, FundTrackerReactDetail, props);
}

export function mountFundTrackerReactManual(
  container: HTMLElement,
  props: Parameters<typeof FundTrackerReactManual>[0],
) {
  return mount(container, FundTrackerReactManual, props);
}

export function mountFundTrackerReactOpex(
  container: HTMLElement,
  props: Parameters<typeof FundTrackerReactOpexAnalytics>[0],
) {
  return mount(container, FundTrackerReactOpexAnalytics, props);
}

export function mountFundTrackerReactOverview(
  container: HTMLElement,
  props: Parameters<typeof FundTrackerReactOverview>[0],
) {
  return mount(container, FundTrackerReactOverview, props);
}

export function mountFundTrackerReactInlineLiquidation(container: HTMLElement, props: Parameters<typeof FundTrackerInlineLiquidation>[0]) {
  return mount(container, FundTrackerInlineLiquidation, props);
}
