const Task = require("../models/Task");
const asyncHandler = require("../middleware/asyncHandler");
const ApiError = require("../utils/ApiError");

/**
 * @desc  List tasks. Regular users see only their own tasks;
 *        admins can see all tasks (with optional ?owner= filter).
 * @route GET /api/v1/tasks
 * @access Private
 */
const getTasks = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 10, 100);
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.user.role !== "admin") {
    filter.owner = req.user._id;
  } else if (req.query.owner) {
    filter.owner = req.query.owner;
  }
  if (req.query.status) filter.status = req.query.status;

  const [tasks, total] = await Promise.all([
    Task.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Task.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: {
      tasks,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    },
  });
});

/**
 * @desc  Get a single task by id (owner or admin only)
 * @route GET /api/v1/tasks/:id
 * @access Private
 */
const getTask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, "Task not found");

  if (req.user.role !== "admin" && String(task.owner) !== String(req.user._id)) {
    throw new ApiError(403, "You do not have access to this task");
  }

  res.status(200).json({ success: true, data: { task } });
});

/**
 * @desc  Create a new task, owned by the requesting user
 * @route POST /api/v1/tasks
 * @access Private
 */
const createTask = asyncHandler(async (req, res) => {
  const { title, description, status, priority } = req.body;
  const task = await Task.create({
    title,
    description,
    status,
    priority,
    owner: req.user._id,
  });
  res.status(201).json({ success: true, data: { task } });
});

/**
 * @desc  Update a task (owner or admin only)
 * @route PUT /api/v1/tasks/:id
 * @access Private
 */
const updateTask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, "Task not found");

  if (req.user.role !== "admin" && String(task.owner) !== String(req.user._id)) {
    throw new ApiError(403, "You do not have access to this task");
  }

  const allowedFields = ["title", "description", "status", "priority"];
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) task[field] = req.body[field];
  });

  await task.save();
  res.status(200).json({ success: true, data: { task } });
});

/**
 * @desc  Delete a task (owner or admin only)
 * @route DELETE /api/v1/tasks/:id
 * @access Private
 */
const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, "Task not found");

  if (req.user.role !== "admin" && String(task.owner) !== String(req.user._id)) {
    throw new ApiError(403, "You do not have access to this task");
  }

  await task.deleteOne();
  res.status(200).json({ success: true, message: "Task deleted successfully" });
});

/**
 * @desc  Admin-only: list all users (demonstrates a route restricted
 *        purely by role rather than by resource ownership)
 * @route GET /api/v1/tasks/admin/all-users-tasks-summary
 * @access Private/Admin
 */
const adminTasksSummary = asyncHandler(async (req, res) => {
  const summary = await Task.aggregate([
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  res.status(200).json({ success: true, data: { summary } });
});

module.exports = {
  getTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
  adminTasksSummary,
};
