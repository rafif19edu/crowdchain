<?php

namespace Database\Seeders\Demo;

/**
 * The organisations and eight campaigns that `php artisan demo:campaigns`
 * builds for local development. Kept apart from the command so the content
 * is easy to change.
 *
 * Scenario keys (all optional):
 *  - status:    draft | pending_review | live (created on-chain)
 *  - donations: percentages of the goal, one donation each; a project whose
 *               percentages add up to 100 becomes Funded (the last donation
 *               takes the exact remainder)
 *  - release:   number of stages to release after funding (project only)
 *  - proof:     'pending' leaves the last released stage's proof waiting for
 *               the admin; 'recorded' records it on-chain (completes a
 *               single-stage project)
 *  - updates:   progress updates posted by the fundraiser
 *
 * Images live in database/seeders/assets/demo-campaigns (see CREDITS.md).
 * Project stage dates are days after the fundraising deadline.
 */
final class DemoCampaignData
{
    /** Hardhat/anvil test accounts #7–#9: well known keys, hold nothing of value. */
    public const ORGANIZATIONS = [
        'kasih' => [
            'email' => 'kasih@crowdchain.test',
            'user' => 'Aisyah Rahman',
            'wallet' => '0x14dc79964da2c08b23698b3d3cc7ca32193d9955',
            'name' => 'Rumah Kasih Ipoh',
            'registration_no' => 'JKM-DEMO-0101',
            'institution_category' => 'childrens_home',
            'address' => '27 Jalan Raja Musa Aziz',
            'postcode' => '30300',
            'district' => 'Kinta',
            'state' => 'Perak',
            'phone' => '05-2417788',
            'beneficiaries_count' => 40,
            'bank_name' => 'Maybank',
            'pic_position' => 'Home Manager',
        ],
        'harapan' => [
            'email' => 'harapan@crowdchain.test',
            'user' => 'Rajesh Kumar',
            'wallet' => '0x23618e81e3f5cdf7f54c3d65f7fbc0abf5b21e8f',
            'name' => 'Pusat Jagaan Harapan Seremban',
            'registration_no' => 'JKM-DEMO-0202',
            'institution_category' => 'elderly_care',
            'address' => '8 Jalan Temiang',
            'postcode' => '70200',
            'district' => 'Seremban',
            'state' => 'Negeri Sembilan',
            'phone' => '06-7623311',
            'beneficiaries_count' => 55,
            'bank_name' => 'CIMB Bank',
            'pic_position' => 'Centre Director',
        ],
        'sejahtera' => [
            'email' => 'sejahtera@crowdchain.test',
            'user' => 'Lim Mei Ling',
            'wallet' => '0xa0ee7a142d267c1f36714e4a8f75612f20a79720',
            'name' => 'Rumah Sejahtera Kuantan',
            'registration_no' => 'JKM-DEMO-0303',
            'institution_category' => 'childrens_home',
            'address' => '15 Jalan Beserah',
            'postcode' => '25300',
            'district' => 'Kuantan',
            'state' => 'Pahang',
            'phone' => '09-5134400',
            'beneficiaries_count' => 32,
            'bank_name' => 'Bank Islam',
            'pic_position' => 'Administrator',
        ],
    ];

    public const CAMPAIGNS = [
        [
            'org' => 'kasih',
            'cover' => 'meals.jpg',
            'gallery' => ['meals-2.jpg'],
            'plan' => [
                'type' => 'weekly',
                'title' => 'Weekly meals for 40 children at Rumah Kasih',
                'category' => 'food_daily_needs',
                'description' => "Rumah Kasih Ipoh is home to 40 children aged 6 to 17. Rice, cooking oil, eggs and fresh vegetables are our biggest monthly cost, and since a regular sponsor ended their support in October we have been buying food week by week.\n\nThis campaign covers six weeks of groceries. Each week's money unlocks on Monday and is spent the same day at our usual wholesaler in Pasir Puteh. Every receipt is uploaded as proof before the next week is released.\n\nRM 1,200 feeds all 40 children three meals a day for one week.",
                'weekly_amount_myr' => '1200.00',
                'weeks_count' => 6,
                'items' => [
                    ['name' => 'Rice (10 kg bag)', 'quantity' => 6, 'unit' => 'bag', 'est_price_myr' => '38.00'],
                    ['name' => 'Chicken', 'quantity' => 25, 'unit' => 'kg', 'est_price_myr' => '9.60'],
                    ['name' => 'Eggs (tray of 30)', 'quantity' => 8, 'unit' => 'tray', 'est_price_myr' => '13.50'],
                    ['name' => 'Fresh vegetables', 'quantity' => 30, 'unit' => 'kg', 'est_price_myr' => '4.80'],
                    ['name' => 'Cooking oil (5 kg)', 'quantity' => 2, 'unit' => 'bottle', 'est_price_myr' => '31.00'],
                    ['name' => 'Fish', 'quantity' => 15, 'unit' => 'kg', 'est_price_myr' => '14.00'],
                    ['name' => 'Milk powder (2 kg)', 'quantity' => 3, 'unit' => 'tin', 'est_price_myr' => '52.00'],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [12, 8, 9, 6], 'updates' => [
                'Thank you to everyone who has given so far. We have already confirmed the order for the first week with our wholesaler.',
            ]],
        ],
        [
            'org' => 'kasih',
            'cover' => 'uniform.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'School uniforms and books for the 2027 school year',
                'category' => 'education',
                'description' => "When school starts in January, 34 of our children need new uniforms, shoes and workbooks. Most of them have outgrown last year's clothes, and the workbook lists from their schools arrived this month.\n\nWe have quotations from a uniform shop in Ipoh and a bookshop near SK Cator Avenue. The money is released in three stages, and each stage needs receipts before the next one is paid.",
                'goal_myr' => '6000.00',
                'duration_days' => 30,
                'stages' => [
                    ['title' => 'Uniforms for 34 children', 'description' => 'Two sets each of shirts, trousers or pinafores', 'amount_myr' => '2800.00', 'after_deadline_days' => 7],
                    ['title' => 'School shoes and socks', 'description' => 'One pair of white canvas shoes and three pairs of socks each', 'amount_myr' => '1200.00', 'after_deadline_days' => 14],
                    ['title' => 'Workbooks and stationery', 'description' => 'Workbooks from each school list, plus pencils, rulers and bags', 'amount_myr' => '2000.00', 'after_deadline_days' => 21],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [20, 15, 10, 9, 6]],
        ],
        [
            'org' => 'kasih',
            'cover' => 'roof.jpg',
            'gallery' => ['roof-2.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Repair the leaking roof of the boys’ hostel',
                'category' => 'facilities_maintenance',
                'description' => "The zinc roof over the boys' hostel is more than 20 years old. During the November rains water came through in four places, two of them directly above beds, and part of the ceiling board has started to sag.\n\nA contractor inspected the roof and quoted RM 12,000 to remove the old sheets, fit new insulated roofing and replace the damaged ceiling. The work is split into three stages so donors can see each part finished before the next payment.",
                'goal_myr' => '12000.00',
                'duration_days' => 21,
                'stages' => [
                    ['title' => 'Remove the old roof sheets', 'description' => 'Strip and dispose of the rusted zinc and check the trusses', 'amount_myr' => '3000.00', 'after_deadline_days' => 10],
                    ['title' => 'Fit new insulated roofing', 'description' => 'Metal deck roofing with insulation and new gutters', 'amount_myr' => '6000.00', 'after_deadline_days' => 30],
                    ['title' => 'Ceiling and paint', 'description' => 'Replace water-damaged ceiling boards and repaint the dormitory', 'amount_myr' => '3000.00', 'after_deadline_days' => 45],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [30, 25, 20, 15, 10], 'release' => 1, 'proof' => 'pending', 'updates' => [
                'The goal has been reached. Thank you! The contractor starts removing the old roof sheets next week.',
                'The old roof is off and the trusses are in good condition. Receipts for stage 1 have been submitted for review.',
            ]],
        ],
        [
            'org' => 'harapan',
            'cover' => 'dialysis.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Dialysis transport for elderly residents',
                'category' => 'healthcare',
                'description' => "Nine of our residents need dialysis three times a week at a centre in Rasah. We currently rely on volunteers' cars, which is hard on residents who use wheelchairs and leaves us stuck when a volunteer is unavailable.\n\nThis campaign pays for a wheelchair-accessible van on a six-month rental, plus a part-time driver. After six months we will report on every trip made.",
                'goal_myr' => '8500.00',
                'duration_days' => 45,
                'stages' => [
                    ['title' => 'Van rental and ramp fitting (3 months)', 'description' => 'Deposit, first three months and a fold-out wheelchair ramp', 'amount_myr' => '5000.00', 'after_deadline_days' => 7],
                    ['title' => 'Driver and fuel (6 months)', 'description' => 'Part-time driver allowance and fuel for 78 trips', 'amount_myr' => '3500.00', 'after_deadline_days' => 30],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [10, 6, 4]],
        ],
        [
            'org' => 'harapan',
            'cover' => 'flood.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Flood relief kits for families in Kelantan',
                'category' => 'emergency',
                'description' => "Families in Pasir Mas and Rantau Panjang lost food, mattresses and school things in this month's floods. Our sister centre in Kota Bharu has a list of 150 families who have gone home but have nothing left to restart with.\n\nEach kit has rice, dry food, a mattress, a blanket, hygiene items and a school bag for every child. Kits are packed in Seremban and driven up in two trips.",
                'goal_myr' => '15000.00',
                'duration_days' => 14,
                'stages' => [
                    ['title' => 'First 75 kits', 'description' => 'Buy, pack and deliver kits to Pasir Mas', 'amount_myr' => '7500.00', 'after_deadline_days' => 5],
                    ['title' => 'Second 75 kits', 'description' => 'Buy, pack and deliver kits to Rantau Panjang', 'amount_myr' => '7500.00', 'after_deadline_days' => 12],
                ],
            ],
            'scenario' => ['status' => 'pending_review'],
        ],
        [
            'org' => 'harapan',
            'cover' => 'breakfast.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'weekly',
                'title' => 'Weekly breakfast for residents and day-care guests',
                'category' => 'food_daily_needs',
                'description' => "Besides our 55 residents, about 20 elderly people from the neighbourhood spend the day with us while their families work. Breakfast is the meal we most often have to cut back on.\n\nThis campaign provides eight weeks of simple, soft breakfasts: porridge, bread, eggs, oats and hot drinks, chosen with advice from the visiting nurse.",
                'weekly_amount_myr' => '650.00',
                'weeks_count' => 8,
                'items' => [
                    ['name' => 'Bread (loaf)', 'quantity' => 40, 'unit' => 'loaf', 'est_price_myr' => '4.20'],
                    ['name' => 'Eggs (tray of 30)', 'quantity' => 6, 'unit' => 'tray', 'est_price_myr' => '13.50'],
                    ['name' => 'Rolled oats (1 kg)', 'quantity' => 10, 'unit' => 'pack', 'est_price_myr' => '12.90'],
                    ['name' => 'Rice for porridge (10 kg)', 'quantity' => 2, 'unit' => 'bag', 'est_price_myr' => '38.00'],
                    ['name' => 'Low-fat milk (1 L)', 'quantity' => 20, 'unit' => 'carton', 'est_price_myr' => '7.50'],
                ],
            ],
            'scenario' => ['status' => 'draft'],
        ],
        [
            'org' => 'sejahtera',
            'cover' => 'solar.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Solar water heater for the girls’ dormitory',
                'category' => 'facilities_maintenance',
                'description' => "The electric water heater in the girls' dormitory broke in the middle of the year, and 18 girls have been bathing in cold water since. A replacement electric heater would also add about RM 150 a month to our electricity bill.\n\nA local installer quoted RM 3,000 for a 300-litre solar water heater, installed with a two-year warranty. It needs very little maintenance and costs nothing to run.",
                'goal_myr' => '3000.00',
                'duration_days' => 14,
                'stages' => [
                    ['title' => 'Buy and install the solar water heater', 'description' => '300-litre unit, roof mounting and plumbing', 'amount_myr' => '3000.00', 'after_deadline_days' => 7],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [40, 35, 25], 'release' => 1, 'proof' => 'recorded', 'updates' => [
                'The solar water heater was installed on Saturday and the girls had their first hot showers in months. Thank you to every donor!',
            ]],
        ],
        [
            'org' => 'sejahtera',
            'cover' => 'computer.jpg',
            'gallery' => ['computer-2.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Refurbish the computer lab for homework and online classes',
                'category' => 'education',
                'description' => "Our children share four old desktop computers, two of which no longer start. With more homework and SPM revision now done online, the older children queue late into the night.\n\nWe want to turn the study room into a small computer lab: 12 refurbished computers, proper desks and chairs, safe wiring and a fibre internet line. Each stage is paid only after the previous one is done and receipted.",
                'goal_myr' => '20000.00',
                'duration_days' => 60,
                'stages' => [
                    ['title' => 'Wiring and internet line', 'description' => 'Electrician to add sockets and a fibre connection', 'amount_myr' => '3500.00', 'after_deadline_days' => 7],
                    ['title' => '12 refurbished computers', 'description' => 'Desktop computers with monitors and a two-year warranty', 'amount_myr' => '10800.00', 'after_deadline_days' => 21],
                    ['title' => 'Desks and chairs', 'description' => 'Twelve study desks and chairs', 'amount_myr' => '3900.00', 'after_deadline_days' => 30],
                    ['title' => 'Printer and software', 'description' => 'A laser printer, paper and one year of office software', 'amount_myr' => '1800.00', 'after_deadline_days' => 40],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [25, 20, 15, 12, 8, 5], 'updates' => [
                'We are almost there! The electrician has visited and confirmed the wiring plan.',
            ]],
        ],
    ];
}
