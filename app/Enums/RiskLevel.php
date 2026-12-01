<?php

namespace App\Enums;

/** D-39: >=70 low, 40-69 medium, <40 high. */
enum RiskLevel: string
{
    case Low = 'low';
    case Medium = 'medium';
    case High = 'high';

    public static function fromScore(int $score): self
    {
        return match (true) {
            $score >= 70 => self::Low,
            $score >= 40 => self::Medium,
            default => self::High,
        };
    }
}
