import * as dashboardService from '../services/dashboard.service.js';

export const getSummary = async (req, res, next) => {
  try {
    const summary = await dashboardService.getDashboardSummary(
      req.user,
      req.validatedQuery
    );
    return res.status(200).json({
      status: 'ok',
      data: { summary },
    });
  } catch (error) {
    return next(error);
  }
};
