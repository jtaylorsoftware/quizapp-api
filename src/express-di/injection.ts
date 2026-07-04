import DefaultMap from './defaultmap'
import { Constructor } from './common'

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
  if (dependencies.has(target)) return
  dependencies.set(target, new Set<Constructor>())

  const targetDependencies =
    (Reflect.getMetadata('design:paramtypes', target) as Constructor[]) || []

  for (const dep of targetDependencies) {
    // Check if the dep returned by Reflect.getMetadata is undefined | null, indicating circular dependency.
    // (Reflect.getMetadata seems to pick up circular dependencies on its own with any number of intermediate nodes)
    if (dep == null) {
      throw new Error(
        `Could not get metadata for ${target.name} - possible circular dependency exists involving ${target.name}'s dependencies.`
      )
    }

    // Check if noinject type is being used as a dependency
    if ('noinject' in dep.prototype) {
      throw new TypeError(
        `Cannot use noinject types as dependencies (${target.name} -> _${dep.name}_).`
      )
    }

    dependencies.get(target).add(dep)
    resolveDependencies(dep, dependencies)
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
  if (cache.has(target)) {
    return cache
  }

  // Get dependencies of the target
  const params =
    (Reflect.getMetadata('design:paramtypes', target) as Constructor[]) || []

  // Get dependencies of the target's dependencies
  const injections = params.map((param) => {
    if (param == null) {
      throw new Error('Null parameter received for dependency injection.')
    }
    injectImpl(param, cache)
    return cache.get(param)
  })

  cache.set(target, new target(...injections))
  return cache
}

/**
 * Instantiates a constructor and its transitive constructor dependencies.
 */
export function inject(target: Constructor, cache?: InjectionCache) {
  return injectImpl(target, new Map<Constructor, unknown>(cache))
}
