import DefaultMap from './defaultmap'
import { Constructor } from './common'

const abstractionBindings = new Map<Constructor, Constructor>()

function getBinding(target: Constructor): Constructor {
  return abstractionBindings.get(target) ?? target
}

export function registerAbstraction(
  abstraction: Constructor,
  implementation: Constructor
) {
  const existing = abstractionBindings.get(abstraction)
  if (existing != null && existing !== implementation) {
    throw new Error(
      `Cannot register ${implementation.name} for ${abstraction.name}: ${existing.name} is already bound.`
    )
  }

  abstractionBindings.set(abstraction, implementation)
}

/**
 * Marks a class as needing dependency injection. A class
 * that requires injected properties in its constructor
 * must be decorated with at least Inject.
 * @param _target The target class constructor that should have dependency injection enabled
 */
export function Inject(_target: Constructor) {}

/**
 * Prevents the target constructor from being injected as a dependency. Any attempt to
 * inject this class as a dependency will result in an error.
 * @param target The target class constructor that should have dependency injection disabled
 * @returns The same class constructor that was passed in, with dependency injection disabled
 */
export function DisableInjection<T extends { new (...args: any): {} }>(
  target: T
): T {
  Object.defineProperty(target.prototype, 'noinject', {
    enumerable: true,
  })
  return target
}

type DependencyGraph = DefaultMap<Constructor, Set<Constructor>>
type InjectionCache = Map<Constructor, unknown>

/**
 * Resolves the constructor dependency graph used to determine init order and
 * detect circular references before anything is instantiated.
 */
function resolveDependencies(
  target: Constructor,
  dependencies: DependencyGraph
) {
  const resolvedTarget = getBinding(target)
  if (dependencies.has(resolvedTarget)) return
  dependencies.set(resolvedTarget, new Set<Constructor>())

  const targetDependencies =
    (Reflect.getMetadata('design:paramtypes', resolvedTarget) as
      | Constructor[]
      | undefined) || []

  for (const dep of targetDependencies) {
    const resolvedDep = getBinding(dep)

    // Check if the dep returned by Reflect.getMetadata is undefined | null, indicating circular dependency.
    // (Reflect.getMetadata seems to pick up circular dependencies on its own with any number of intermediate nodes)
    if (resolvedDep == null) {
      throw new Error(
        `Could not get metadata for ${resolvedTarget.name} - possible circular dependency exists involving ${resolvedTarget.name}'s dependencies.`
      )
    }

    // Check if noinject type is being used as a dependency
    if ('noinject' in resolvedDep.prototype) {
      throw new TypeError(
        `Cannot use noinject types as dependencies (${resolvedTarget.name} -> _${resolvedDep.name}_).`
      )
    }

    dependencies.get(resolvedTarget).add(resolvedDep)
    resolveDependencies(resolvedDep, dependencies)
  }
}

/**
 * Resolves the dependency graph for a set of constructor targets.
 */
export function resolveDependencyGraph(targets: Set<Constructor>) {
  const dependencies: DependencyGraph = new DefaultMap<
    Constructor,
    Set<Constructor>
  >(() => new Set<Constructor>())
  targets.forEach((target) => resolveDependencies(target, dependencies))
  return dependencies
}

/**
 * Recursively instantiates constructors and memoizes the results in the injection cache.
 */
function injectImpl(
  target: Constructor,
  cache: InjectionCache
): InjectionCache {
  const resolvedTarget = getBinding(target)

  if (cache.has(resolvedTarget)) {
    if (target !== resolvedTarget && !cache.has(target)) {
      cache.set(target, cache.get(resolvedTarget))
    }
    return cache
  }

  // Get dependencies of the target
  const params =
    (Reflect.getMetadata('design:paramtypes', resolvedTarget) as
      | Constructor[]
      | undefined) || []

  // Get dependencies of the target's dependencies
  const injections = params.map((param) => {
    const resolvedParam = getBinding(param)

    if (resolvedParam == null) {
      throw new Error('Null parameter received for dependency injection.')
    }
    injectImpl(resolvedParam, cache)
    return cache.get(resolvedParam)
  })

  cache.set(resolvedTarget, new resolvedTarget(...injections))
  if (target !== resolvedTarget) {
    cache.set(target, cache.get(resolvedTarget))
  }
  return cache
}

/**
 * Instantiates a constructor and its transitive constructor dependencies.
 */
export function inject(target: Constructor, cache?: InjectionCache) {
  return injectImpl(target, new Map<Constructor, unknown>(cache))
}
