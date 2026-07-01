const express = require("express");
const { body } = require("express-validator");
const validate = require("../middleware/validate");
const { protect } = require("../middleware/auth");
const { authorize } = require("../middleware/rbac");
const {
  getTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
  adminTasksSummary,
} = require("../controllers/taskController");

const router = express.Router();

router.use(protect);

const createTaskRules = [
  body("title").trim().notEmpty().withMessage("Title is required").isLength({ max: 150 }),
  body("description").optional().isLength({ max: 2000 }),
  body("status").optional().isIn(["pending", "in-progress", "completed"]),
  body("priority").optional().isIn(["low", "medium", "high"]),
];

const updateTaskRules = [
  body("title").optional().trim().notEmpty().withMessage("Title cannot be empty").isLength({ max: 150 }),
  body("description").optional().isLength({ max: 2000 }),
  body("status").optional().isIn(["pending", "in-progress", "completed"]),
  body("priority").optional().isIn(["low", "medium", "high"]),
];

/**
 * @openapi
 * /tasks:
 *   get:
 *     summary: List tasks (own tasks for users, all tasks for admins)
 *     tags: [Tasks]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer }
 *       - in: query
 *         name: limit
 *         schema: { type: integer }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [pending, in-progress, completed] }
 *     responses:
 *       200: { description: List of tasks }
 *   post:
 *     summary: Create a new task
 *     tags: [Tasks]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title]
 *             properties:
 *               title: { type: string }
 *               description: { type: string }
 *               status: { type: string, enum: [pending, in-progress, completed] }
 *               priority: { type: string, enum: [low, medium, high] }
 *     responses:
 *       201: { description: Task created }
 */
router.route("/").get(getTasks).post(createTaskRules, validate, createTask);

/**
 * @openapi
 * /tasks/admin/summary:
 *   get:
 *     summary: (Admin only) Aggregate task counts by status across all users
 *     tags: [Tasks]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Summary data }
 *       403: { description: Forbidden - admin role required }
 */
router.get("/admin/summary", authorize("admin"), adminTasksSummary);

/**
 * @openapi
 * /tasks/{id}:
 *   get:
 *     summary: Get a single task by id
 *     tags: [Tasks]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Task detail }
 *       404: { description: Task not found }
 *   put:
 *     summary: Update a task
 *     tags: [Tasks]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Task updated }
 *   delete:
 *     summary: Delete a task
 *     tags: [Tasks]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: Task deleted }
 */
router
  .route("/:id")
  .get(getTask)
  .put(updateTaskRules, validate, updateTask)
  .delete(deleteTask);

module.exports = router;
