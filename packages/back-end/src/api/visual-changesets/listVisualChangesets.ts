import { ListVisualChangesetsResponse } from "../../../types/openapi";
import {
  findVisualChangesetsByExperiment,
  toVisualChangesetApiInterface,
} from "../../models/VisualChangesetModel";
import { getExperimentById } from "../../models/ExperimentModel";
import { createApiRequestHandler } from "../../util/handler";
import { listVisualChangesetsValidator } from "../../validators/openapi";

export const listVisualChangesets = createApiRequestHandler(
  listVisualChangesetsValidator
)(
  async (req): Promise<ListVisualChangesetsResponse> => {
    if (!(await getExperimentById(req.context, req.params.id))) {
      throw new Error("Could not find experiment");
    }
    const visualChangesets = await findVisualChangesetsByExperiment(
      req.params.id,
      req.organization.id
    );

    return {
      visualChangesets: visualChangesets.map((visualChangeset) =>
        toVisualChangesetApiInterface(visualChangeset)
      ),
    };
  }
);
