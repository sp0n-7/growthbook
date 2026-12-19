import { Response } from "express";
import { AuthRequest } from "../types/AuthRequest";
import { DiscussionParentType } from "../../types/discussion";
import {
  addComment,
  getDiscussionByParent,
  getLastNDiscussions,
  getProjectsByParentId,
} from "../services/discussions";
import { getContextFromReq } from "../services/organizations";
import { ReqContext } from "../../types/organization";

async function canReadDiscussionParent(
  context: ReqContext,
  parentType: DiscussionParentType,
  parentId: string
): Promise<boolean> {
  try {
    return context.permissions.canReadMultiProjectResource(
      await getProjectsByParentId(context, parentType, parentId)
    );
  } catch {
    // Parent not found, unreadable, or an unsupported type.
    return false;
  }
}

export async function postDiscussions(
  req: AuthRequest<
    { comment: string },
    { parentId: string; parentType: DiscussionParentType }
  >,
  res: Response
) {
  const context = getContextFromReq(req);
  const { org, userId, email, userName } = context;

  const { parentId, parentType } = req.params;
  const { comment } = req.body;

  try {
    const projects = await getProjectsByParentId(context, parentType, parentId);

    if (!context.permissions.canAddComment(projects)) {
      context.permissions.throwPermissionError();
    }
    await addComment(
      org.id,
      parentType,
      parentId,
      { id: userId, email: email, name: userName },
      comment
    );
    res.status(200).json({
      status: 200,
    });
  } catch (e) {
    res.status(400).json({
      status: 400,
      message: e.message,
    });
  }
}

export async function deleteComment(
  req: AuthRequest<
    null,
    {
      parentId: string;
      parentType: DiscussionParentType;
      index: string;
    }
  >,
  res: Response
) {
  const context = getContextFromReq(req);
  const { org, userId } = context;
  const { parentId, parentType, index } = req.params;

  try {
    const projects = await getProjectsByParentId(context, parentType, parentId);

    if (!context.permissions.canAddComment(projects)) {
      context.permissions.throwPermissionError();
    }

    const i = parseInt(index);

    const discussion = await getDiscussionByParent(
      org.id,
      parentType,
      parentId
    );
    if (!discussion) {
      return res.status(404).json({
        status: 404,
        message: "Discussion not found",
      });
    }

    const current = discussion.comments[parseInt(index)];
    if (current && current?.userId !== userId) {
      return res.status(403).json({
        status: 403,
        message: "Only the original author can delete a comment",
      });
    }

    discussion.comments.splice(i, 1);
    discussion.markModified("comments");

    await discussion.save();
    return res.status(200).json({
      status: 200,
    });
  } catch (e) {
    return res.status(400).json({
      status: 400,
      message: e.message || "Error deleting comment",
    });
  }
}

export async function putComment(
  req: AuthRequest<
    { comment: string },
    {
      parentId: string;
      parentType: DiscussionParentType;
      index: string;
    }
  >,
  res: Response
) {
  const context = getContextFromReq(req);
  const { org, userId } = context;
  const { parentId, parentType, index } = req.params;
  const { comment } = req.body;

  try {
    const projects = await getProjectsByParentId(context, parentType, parentId);

    if (!context.permissions.canAddComment(projects)) {
      context.permissions.throwPermissionError();
    }

    const i = parseInt(index);

    const discussion = await getDiscussionByParent(
      org.id,
      parentType,
      parentId
    );
    if (!discussion || !discussion.comments[i]) {
      return res.status(404).json({
        status: 404,
        message: "Discussion not found",
      });
    }

    const current = discussion.comments[i];
    if (current.userId !== userId) {
      return res.status(403).json({
        status: 403,
        message: "Only the original author can edit a comment",
      });
    }

    current.content = comment;
    current.edited = true;
    discussion.dateUpdated = new Date();

    discussion.markModified("comments");

    await discussion.save();
    return res.status(200).json({
      status: 200,
    });
  } catch (e) {
    return res.status(400).json({
      status: 400,
      message: e.message || "Error saving comment",
    });
  }
}

export async function getDiscussion(
  req: AuthRequest<
    null,
    { parentId: string; parentType: DiscussionParentType }
  >,
  res: Response
) {
  const context = getContextFromReq(req);
  const { org } = context;
  const { parentId, parentType } = req.params;

  if (!(await canReadDiscussionParent(context, parentType, parentId))) {
    context.permissions.throwPermissionError();
  }

  try {
    const discussion = await getDiscussionByParent(
      org.id,
      parentType,
      parentId
    );
    res.status(200).json({
      status: 200,
      discussion,
    });
  } catch (e) {
    res.status(400).json({
      status: 400,
      message: e.message,
    });
  }
}

const RECENT_DISCUSSION_MAX_PAGES = 5;

export async function getRecentDiscussions(
  req: AuthRequest<null, { num: string }>,
  res: Response
) {
  const context = getContextFromReq(req);
  const { org } = context;
  const { num } = req.params;
  let intNum = parseInt(num);
  if (intNum > 100) intNum = 100;

  try {
    // since deletes can update the dateUpdated, we want to give ourselves a bit of buffer.
    const wanted = intNum + 5;
    const discussions: Awaited<ReturnType<typeof getLastNDiscussions>> = [];
    // Unreadable discussions can fill a page, so keep reading. Bounded so a
    // caller with little access doesn't scan the whole collection.
    for (
      let page = 0;
      page < RECENT_DISCUSSION_MAX_PAGES && discussions.length < wanted;
      page++
    ) {
      const batch = await getLastNDiscussions(org.id, wanted, page * wanted);
      const readable = await Promise.all(
        batch.map((d) =>
          canReadDiscussionParent(
            context,
            d.parentType as DiscussionParentType,
            d.parentId
          )
        )
      );
      // A comment landing mid-scan shifts the offsets, so a discussion can
      // come back on a later page.
      discussions.push(
        ...batch.filter(
          (d, i) => readable[i] && !discussions.some((seen) => seen.id === d.id)
        )
      );
      if (batch.length < wanted) break;
    }

    let recent: {
      content: string;
      date: Date;
      userId: string;
      userName: string;
      userEmail: string;
      parentType: string;
      parentId: string;
    }[] = [];
    discussions.forEach((d) => {
      d.comments.forEach((c) => {
        recent.push({
          content: c.content,
          date: c.date,
          userId: c.userId,
          userName: c.userName,
          userEmail: c.userEmail,
          parentType: d.parentType,
          parentId: d.parentId,
        });
      });
    });
    recent = recent.sort((a, b) => b.date.getTime() - a.date.getTime());

    res.status(200).json({
      status: 200,
      discussions: recent.slice(0, intNum),
    });
  } catch (e) {
    res.status(400).json({
      status: 400,
      message: e.message,
    });
  }
}
