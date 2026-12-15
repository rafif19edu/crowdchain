<?php

namespace App\Support;

use Brick\Math\BigDecimal;
use Brick\Math\BigInteger;
use Brick\Math\RoundingMode;

/**
 * Exact money arithmetic for wei, ETH and RM (decision T1: no floats).
 * 1 ETH = 10^18 wei. Amounts travel as decimal strings.
 */
final class Wei
{
    public const DECIMALS = 18;

    /** RM -> wei at a rate (RM per 1 ETH), rounded down. */
    public static function fromMyr(string $myr, string $myrPerEth): string
    {
        return (string) BigDecimal::of($myr)
            ->multipliedBy(BigDecimal::of(10)->power(self::DECIMALS))
            ->dividedBy($myrPerEth, 0, RoundingMode::Down);
    }

    /** wei -> RM at a rate, 2 decimal places. */
    public static function toMyr(string $wei, string $myrPerEth): string
    {
        return (string) BigDecimal::of($wei)
            ->multipliedBy($myrPerEth)
            ->dividedBy(BigDecimal::of(10)->power(self::DECIMALS), 2, RoundingMode::HalfUp);
    }

    /** wei -> "RM 1,234.56" for text users read (the app shows money only in ringgit). */
    public static function toRm(string $wei, ?string $myrPerEth): string
    {
        return $myrPerEth === null ? 'RM —' : self::rm(self::toMyr($wei, $myrPerEth));
    }

    /** "1234.5" -> "RM 1,234.50". */
    public static function rm(string $myr): string
    {
        $value = BigDecimal::of($myr)->toScale(2, RoundingMode::HalfUp);
        [$int, $frac] = explode('.', (string) $value->abs());

        return ($value->isNegative() ? '-' : '').'RM '.strrev(implode(',', str_split(strrev($int), 3))).'.'.$frac;
    }

    /** wei -> ETH string with up to 18 decimals, trailing zeros trimmed. */
    public static function toEth(string $wei): string
    {
        $eth = (string) BigDecimal::ofUnscaledValue($wei, self::DECIMALS)->strippedOfTrailingZeros();

        return str_contains($eth, '.') ? $eth : $eth.'.0';
    }

    public static function add(string ...$values): string
    {
        return (string) array_reduce($values, fn (BigInteger $sum, string $v) => $sum->plus($v), BigInteger::zero());
    }

    public static function sub(string $a, string $b): string
    {
        return (string) BigInteger::of($a)->minus($b);
    }

    public static function compare(string $a, string $b): int
    {
        return BigInteger::of($a)->compareTo($b);
    }

    public static function fromHex(string $hex): string
    {
        $hex = preg_replace('/^0x/i', '', $hex) ?: '0';

        return (string) BigInteger::fromBase(ltrim($hex, '0') ?: '0', 16);
    }

    public static function toHex(string $wei): string
    {
        return '0x'.BigInteger::of($wei)->toBase(16);
    }
}
