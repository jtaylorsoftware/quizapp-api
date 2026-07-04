import 'reflect-metadata'
import { ApplicationBase } from './application'
import { Constructor } from './common'
import { ControllerBase } from './controller'
import DefaultMap from './defaultmap'
import { inject, resolveDependencyGraph } from './injection'

type DependencyGraph = DefaultMap<Constructor, Set<Constructor>>
type Client = { onInit?: Function }

/**
 * Holds all instantiated dependencies keyed by constructor identity.
 */
export class DIContainer<ApplicationType extends Constructor> {
  constructor(
    private readonly instances: Map<Constructor, unknown>,
    private readonly applicationCtor: ApplicationType
  ) {}

  get<T extends Constructor>(target: T): InstanceType<T> {
    const instance = this.instances.get(target)
    if (instance == null) {
      throw new Error(`No instance found for dependency ${target.name}.`)
    }
    return instance as InstanceType<T>
  }

  has<T extends Constructor>(target: T): boolean {
    return this.instances.has(target)
  }

  get application(): ApplicationBase {
    const app = this.get(this.applicationCtor)
    assertApplicationBase(app, this.applicationCtor)
    return app
  }

  values(): unknown[] {
    return Array.from(this.instances.values())
  }
}

function injectAll(dependencies: Set<Constructor>): Map<Constructor, unknown> {
  let cache = new Map<Constructor, unknown>()
  dependencies.forEach((Dep) => {
    cache = inject(Dep, cache)
  })
  return cache
}

async function initImpl(
  client: Constructor,
  clientCache: Map<Constructor, unknown>,
  dependencyGraph: DependencyGraph,
  initializedClients: Set<Constructor>
): Promise<Set<Constructor>> {
  if (initializedClients.has(client)) {
    return initializedClients
  }

  const dependencies = dependencyGraph.get(client)
  if (dependencies.size > 0) {
    for (const dependency of dependencies) {
      initializedClients = await initImpl(
        dependency,
        clientCache,
        dependencyGraph,
        initializedClients
      )
    }
  }

  const instance = clientCache.get(client) as Client | undefined
  if (instance?.onInit) {
    const result = instance.onInit()
    if (result instanceof Promise) {
      await result
    }
  }

  return new Set<Constructor>(initializedClients).add(client)
}

async function init(
  clientCache: Map<Constructor, unknown>,
  dependencyGraph: DependencyGraph
) {
  let initializedClients = new Set<Constructor>()

  for (const entry of dependencyGraph) {
    const clientCtor = entry[0]

    initializedClients = await initImpl(
      clientCtor,
      clientCache,
      dependencyGraph,
      initializedClients
    )
  }

  if (clientCache.size !== initializedClients.size) {
    throw new Error('Not all clients could be initialized')
  }
}

function bindRoutes(
  application: ApplicationBase,
  controllers: ControllerBase[]
) {
  application.bindRoutes(application)

  controllers.forEach((controller) => {
    controller.bindRoutes(controller)
    application.ex.use(controller.config?.root ?? '', controller.router)
  })
}

function isController(t: unknown): t is ControllerBase {
  return (
    !!t &&
    typeof t === 'object' &&
    'router' in t &&
    'bindRoutes' in t &&
    typeof t.bindRoutes === 'function'
  )
}

/**
 * Verifies that the decorated application instance exposes the runtime members
 * required for route binding.
 */
function assertApplicationBase(
  value: unknown,
  source: Constructor
): asserts value is ApplicationBase {
  if (
    value == null ||
    typeof value !== 'object' ||
    !('ex' in value) ||
    !('bindRoutes' in value) ||
    typeof value.bindRoutes !== 'function'
  ) {
    throw new TypeError(
      `Dependency ${source.name} is missing application members. Ensure it is decorated with @Application(...).`
    )
  }
}

/**
 * Instantiates the application, services, and controllers.
 */
export default async function bootstrap<
  ApplicationType extends Constructor,
  ControllerType extends Constructor,
  ServiceType extends Constructor,
>(
  Application: ApplicationType,
  controllers?: ControllerType[],
  services?: ServiceType[]
): Promise<DIContainer<ApplicationType>> {
  const dependencies = new Set<Constructor>([
    Application,
    ...(services ?? []),
    ...(controllers ?? []),
  ])

  const clientCache = injectAll(dependencies)
  const app = clientCache.get(Application)
  assertApplicationBase(app, Application)

  const dependencyGraph = resolveDependencyGraph(dependencies)

  await init(clientCache, dependencyGraph)

  bindRoutes(app, Array.from(clientCache.values()).filter(isController))

  return new DIContainer(clientCache, Application)
}
