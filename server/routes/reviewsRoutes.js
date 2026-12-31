const express = require('express');
const { requireAdmin } = require('../middleware/auth');
const {
  listReviews,
  getReviewById,
  toggleReviewArchived,
} = require('../controllers/reviewsController');

const router = express.Router();

router.use(requireAdmin);

router.get('/', listReviews);
router.get('/:id', getReviewById);
router.patch('/:id/archive', toggleReviewArchived);

module.exports = router;
