/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as assembly from "../assembly.js";
import type * as assemblyState from "../assemblyState.js";
import type * as cases from "../cases.js";
import type * as clinicSources from "../clinicSources.js";
import type * as clinics from "../clinics.js";
import type * as clinicsState from "../clinicsState.js";
import type * as http from "../http.js";
import type * as specialties from "../specialties.js";
import type * as triage from "../triage.js";
import type * as triageState from "../triageState.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  assembly: typeof assembly;
  assemblyState: typeof assemblyState;
  cases: typeof cases;
  clinicSources: typeof clinicSources;
  clinics: typeof clinics;
  clinicsState: typeof clinicsState;
  http: typeof http;
  specialties: typeof specialties;
  triage: typeof triage;
  triageState: typeof triageState;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
