<?php

namespace App\Enums;

/** D-25 */
enum CampaignCategory: string
{
    case FoodDailyNeeds = 'food_daily_needs';
    case Education = 'education';
    case Healthcare = 'healthcare';
    case FacilitiesMaintenance = 'facilities_maintenance';
    case Emergency = 'emergency';
    case Others = 'others';
}
