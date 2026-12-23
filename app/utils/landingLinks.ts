import type { Project } from '../../shared/project'
import { SHARE_PARAM, encodeShare } from '../../shared/share'

/** The simulator's route: the one place the landing page takes it from. */
export const SIM_PATH = '/sim'
export const REPO_URL = 'https://github.com/xouyi/ElectroWare'

/** Hash that opens an example in the simulator (and, on a phone, its build guide): a normal share link. */
export const exampleHash = async (project: Project) => `${SHARE_PARAM}${await encodeShare(project)}`
