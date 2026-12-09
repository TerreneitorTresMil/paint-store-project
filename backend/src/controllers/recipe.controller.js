import * as recipeService from '../services/recipe.service.js';

export const preview = async (req, res, next) => {
  try {
    const previewData = await recipeService.previewRecipe(req.body);
    return res.status(200).json({
      status: 'ok',
      data: { preview: previewData },
    });
  } catch (error) {
    return next(error);
  }
};

export const list = async (req, res, next) => {
  try {
    const result = await recipeService.listRecipes(req.user, req.validatedQuery);
    return res.status(200).json({
      status: 'ok',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const recipe = await recipeService.getRecipeById(
      req.user,
      req.validatedParams.id
    );
    return res.status(200).json({
      status: 'ok',
      data: { recipe },
    });
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const recipe = await recipeService.createRecipe(req.body);
    return res.status(201).json({
      status: 'ok',
      message: 'Prepared recipe created successfully',
      data: { recipe },
    });
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const recipe = await recipeService.updateRecipe(
      req.validatedParams.id,
      req.body
    );
    return res.status(200).json({
      status: 'ok',
      message: 'Prepared recipe updated successfully',
      data: { recipe },
    });
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await recipeService.deleteRecipe(req.validatedParams.id);
    return res.status(200).json({
      status: 'ok',
      message: 'Prepared recipe deleted successfully',
    });
  } catch (error) {
    return next(error);
  }
};
