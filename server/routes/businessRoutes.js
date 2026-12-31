const express = require('express');
const {
  listBusinesses,
  getBusinessById,
  createBusiness,
  updateBusiness,
  toggleBusinessStatus,
  toggleBusinessArchived,
  deleteBusiness,
  getBusinessQr,
  regenerateBusinessQr,
  downloadBusinessQrPng,
} = require('../controllers/businessController');
const { requireAdmin } = require('../middleware/auth');
const { uploadLogo } = require('../middleware/upload');

const router = express.Router();

router.use(requireAdmin);

router.get('/', listBusinesses);
router.post('/', uploadLogo.single('logo'), createBusiness);
router.get('/:id', getBusinessById);
router.put('/:id', uploadLogo.single('logo'), updateBusiness);
router.patch('/:id/status', toggleBusinessStatus);
router.patch('/:id/archive', toggleBusinessArchived);
router.delete('/:id', deleteBusiness);

router.get('/:id/qr', getBusinessQr);
router.post('/:id/qr/regenerate', regenerateBusinessQr);
router.get('/:id/qr/download', downloadBusinessQrPng);

module.exports = router;
