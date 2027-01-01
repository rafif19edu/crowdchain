<?php

namespace Database\Seeders\Demo;

/**
 * The organisations, donors and twenty campaigns that `php artisan demo:campaigns`
 * builds for local development. Kept apart from the command so the content
 * is easy to change.
 *
 * Scenario keys (all optional):
 *  - status:    draft | pending_review | rejected | live (created on-chain)
 *  - reason:    the admin's rejection reason (status rejected)
 *  - wave:      1 or 3 (default). Waves are built in order, each one
 *               finished before the next, so finished campaigns never count
 *               towards an organisation's active limit (D-22, D-125)
 *  - days_ago:  move the campaign's dates back this many days afterwards, so
 *               finished campaigns read as history
 *  - donations: percentages of the goal, one donation each; a project whose
 *               percentages add up to 100 becomes Funded (the last donation
 *               takes the exact remainder)
 *  - release:   number of stages to release (project only). Every stage
 *               before the last gets a recorded proof, since the contract
 *               needs it before the next release. An active project can
 *               release early once donations cover the stage (D-120)
 *  - proof:     'pending' leaves the last released stage's proof waiting for
 *               the admin; 'recorded' records it on-chain (releasing and
 *               proving every stage of a funded project completes it)
 *  - updates:   progress updates posted by the fundraiser: a string, or
 *               ['body' => ..., 'stage' => index, 'images' => [files]]
 *
 * Campaign content is in Malay. Images live in database/seeders/assets/demo-campaigns
 * (see CREDITS.md).
 * Project stage dates are days after the fundraising deadline.
 */
final class DemoCampaignData
{
    /**
     * Demo donors with linked wallets (Hardhat/anvil test accounts #2–#4, well
     * known keys, hold nothing of value), so their dashboards show donations.
     */
    public const DONORS = [
        ['email' => 'izzah@crowdchain.test', 'name' => 'Nurul Izzah Kamal', 'wallet' => '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc'],
        ['email' => 'daniel@crowdchain.test', 'name' => 'Daniel Wong', 'wallet' => '0x90f79bf6eb2c4f870365e785982e1f101e93b906'],
        ['email' => 'kavitha@crowdchain.test', 'name' => 'Kavitha Raman', 'wallet' => '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65'],
    ];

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
            'pic_position' => 'Pengurus Rumah',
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
            'pic_position' => 'Pengarah Pusat',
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
            'pic_position' => 'Pentadbir',
        ],
    ];

    public const CAMPAIGNS = [
        // ---- Gelombang 1: kempen yang telah selesai beberapa bulan lalu ------
        [
            'org' => 'kasih',
            'cover' => 'washing-machines.jpg',
            'gallery' => ['washing-machine-2.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Mesin basuh komersial untuk bilik dobi',
                'category' => 'facilities_maintenance',
                'description' => "Dengan 40 orang kanak-kanak, kami membasuh kira-kira 25 kg pakaian setiap hari termasuk cadar dan baju sekolah. Dua mesin basuh rumah kami rosak dalam tempoh sebulan, dan anak-anak perempuan yang lebih besar terpaksa membasuh dengan tangan selepas pulang dari sekolah.\n\nKempen ini menggantikannya dengan dua mesin basuh komersial 15 kg dan sebuah mesin pengering untuk musim hujan. Pembekal memasangnya bersama paip air baharu dan soket elektrik berasingan.",
                'goal_myr' => '5200.00',
                'duration_days' => 30,
                'stages' => [
                    ['title' => 'Dua mesin basuh komersial 15 kg', 'description' => 'Mesin muatan hadapan dengan waranti tiga tahun', 'amount_myr' => '3800.00', 'after_deadline_days' => 7],
                    ['title' => 'Mesin pengering, paip dan soket elektrik', 'description' => 'Mesin pengering 10 kg, saluran air masuk baharu dan soket khas', 'amount_myr' => '1400.00', 'after_deadline_days' => 14],
                ],
            ],
            'scenario' => ['status' => 'live', 'wave' => 1, 'days_ago' => 150, 'donations' => [25, 20, 15, 15, 10, 10, 5], 'release' => 2, 'proof' => 'recorded', 'updates' => [
                ['body' => 'Sasaran dicapai dalam masa kurang tiga minggu. Terima kasih semua! Mesin sudah ditempah dan akan dihantar pada hari Khamis.', 'stage' => 0],
                ['body' => 'Kedua-dua mesin basuh sudah dipasang dan berfungsi. Anak-anak tidak perlu lagi membasuh cadar dengan tangan selepas sekolah.', 'stage' => 0, 'images' => ['washing-machines.jpg']],
                ['body' => 'Mesin pengering sudah dipasang dan kerja paip selesai, jadi baju sekolah tidak lagi lembap pada musim hujan. Semua resit ada di bahagian bukti. Terima kasih!', 'stage' => 1, 'images' => ['washing-machine-2.jpg']],
            ]],
        ],
        [
            'org' => 'harapan',
            'cover' => 'hospital-bed.jpg',
            'gallery' => ['hospital-bed-2.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Katil hospital boleh laras untuk penghuni terlantar',
                'category' => 'healthcare',
                'description' => "Empat orang penghuni kami terlantar selepas diserang strok. Di atas katil biasa, penjaga terpaksa mengangkat mereka beberapa kali sehari untuk mengiring, menyuap makanan dan menukar pakaian, dan dua orang penjaga mengalami kecederaan belakang tahun ini.\n\nKatil hospital boleh laras dengan pagar sisi dan tilam pelega tekanan menjadikan penjagaan lebih selamat untuk penghuni dan penjaga. Model katil dipilih atas nasihat fisioterapis dari Klinik Kesihatan Seremban.",
                'goal_myr' => '9600.00',
                'duration_days' => 45,
                'stages' => [
                    ['title' => 'Dua katil hospital boleh laras', 'description' => 'Katil manual tiga engkol dengan pagar sisi dan roda', 'amount_myr' => '4800.00', 'after_deadline_days' => 10],
                    ['title' => 'Dua katil lagi dan tilam pelega tekanan', 'description' => 'Dua katil tambahan dan empat tilam tekanan berselang-seli', 'amount_myr' => '4800.00', 'after_deadline_days' => 30],
                ],
            ],
            'scenario' => ['status' => 'live', 'wave' => 1, 'days_ago' => 160, 'donations' => [20, 15, 15, 12, 10, 10, 10, 8], 'release' => 2, 'proof' => 'recorded', 'updates' => [
                ['body' => 'Dua katil pertama tiba hari ini. Mak Esah yang terlantar sejak Mac kini boleh duduk untuk makan tanpa bantuan.', 'stage' => 0, 'images' => ['hospital-bed.jpg']],
                ['body' => 'Keempat-empat katil dan tilam pelega tekanan kini digunakan. Penjaga kami kata mengiring penghuni kini separuh lebih mudah. Terima kasih!', 'stage' => 1, 'images' => ['hospital-bed-2.jpg']],
            ]],
        ],
        [
            'org' => 'sejahtera',
            'cover' => 'bunk-beds.jpg',
            'gallery' => ['bunk-beds-2.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Katil dua tingkat dan tilam untuk asrama baharu',
                'category' => 'facilities_maintenance',
                'description' => "Tahun lalu JKM menempatkan 12 lagi kanak-kanak di rumah kami, dan budak-budak lelaki terpaksa tidur di atas tilam di lantai surau. Seorang penderma membantu kami mengubah suai bekas stor menjadi asrama, tetapi kami tiada perabot untuknya.\n\nKempen ini membeli lapan katil dua tingkat besi, tilam dan bantal baharu, serta loker untuk setiap kanak-kanak supaya mereka ada tempat menyimpan barang sendiri.",
                'goal_myr' => '7500.00',
                'duration_days' => 30,
                'stages' => [
                    ['title' => 'Lapan katil dua tingkat besi', 'description' => 'Rangka besi bersalut serbuk dengan pagar keselamatan', 'amount_myr' => '4400.00', 'after_deadline_days' => 7],
                    ['title' => '16 tilam dan bantal', 'description' => 'Tilam span bersarung kalis air, bantal dan cadar', 'amount_myr' => '2200.00', 'after_deadline_days' => 14],
                    ['title' => 'Loker', 'description' => 'Dua loker besi lapan pintu', 'amount_myr' => '900.00', 'after_deadline_days' => 21],
                ],
            ],
            'scenario' => ['status' => 'live', 'wave' => 1, 'days_ago' => 140, 'donations' => [20, 18, 15, 12, 10, 10, 8, 7], 'release' => 3, 'proof' => 'recorded', 'updates' => [
                ['body' => 'Katil dua tingkat dipasang pada hujung minggu dengan bantuan sukarelawan dari surau berdekatan.', 'stage' => 0, 'images' => ['bunk-beds.jpg']],
                ['body' => 'Tilam, bantal dan cadar sudah ada di setiap katil. Budak-budak lelaki berpindah masuk pada malam Ahad.', 'stage' => 1, 'images' => ['bunk-beds-2.jpg']],
                ['body' => 'Loker sudah dipasang dan setiap kanak-kanak kini ada kunci sendiri. Kempen ini selesai. Terima kasih!', 'stage' => 2],
            ]],
        ],
        [
            'org' => 'sejahtera',
            'cover' => 'solar.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Pemanas air solar untuk asrama perempuan',
                'category' => 'facilities_maintenance',
                'description' => "Pemanas air elektrik di asrama perempuan rosak pada pertengahan tahun, dan 18 orang anak perempuan mandi air sejuk sejak itu. Pemanas elektrik baharu pula akan menambah kira-kira RM 150 sebulan kepada bil elektrik kami.\n\nSeorang pemasang tempatan memberi sebut harga RM 3,000 untuk pemanas air solar 300 liter, siap dipasang dengan waranti dua tahun. Ia hampir tidak memerlukan penyelenggaraan dan tiada kos operasi.",
                'goal_myr' => '3000.00',
                'duration_days' => 14,
                'stages' => [
                    ['title' => 'Beli dan pasang pemanas air solar', 'description' => 'Unit 300 liter, pemasangan di bumbung dan kerja paip', 'amount_myr' => '3000.00', 'after_deadline_days' => 7],
                ],
            ],
            'scenario' => ['status' => 'live', 'wave' => 1, 'days_ago' => 110, 'donations' => [40, 35, 25], 'release' => 1, 'proof' => 'recorded', 'updates' => [
                ['body' => 'Pemanas air solar dipasang pada hari Sabtu dan anak-anak perempuan dapat mandi air panas buat pertama kali dalam beberapa bulan. Terima kasih kepada semua penderma!', 'stage' => 0],
            ]],
        ],
        // ---- Gelombang 3: kempen semasa ---------------------------------------
        [
            'org' => 'kasih',
            'cover' => 'meals.jpg',
            'gallery' => ['meals-2.jpg'],
            'plan' => [
                'type' => 'weekly',
                'title' => 'Makanan mingguan untuk 40 kanak-kanak Rumah Kasih',
                'category' => 'food_daily_needs',
                'description' => "Rumah Kasih Ipoh menjadi tempat tinggal 40 orang kanak-kanak berumur 6 hingga 17 tahun. Beras, minyak masak, telur dan sayur adalah kos bulanan terbesar kami, dan sejak penaja tetap berhenti pada bulan Oktober kami membeli barang dapur dari minggu ke minggu.\n\nKempen ini menampung barang dapur selama enam minggu. Wang setiap minggu dilepaskan pada hari Isnin dan dibelanjakan pada hari yang sama di pemborong biasa kami di Pasir Puteh. Setiap resit dimuat naik sebagai bukti sebelum minggu seterusnya dilepaskan.\n\nRM 1,200 cukup untuk tiga kali makan sehari bagi 40 orang kanak-kanak selama seminggu.",
                'weekly_amount_myr' => '1200.00',
                'weeks_count' => 6,
                'items' => [
                    ['name' => 'Beras (beg 10 kg)', 'quantity' => 6, 'unit' => 'beg', 'est_price_myr' => '228.00'],
                    ['name' => 'Ayam', 'quantity' => 25, 'unit' => 'kg', 'est_price_myr' => '240.00'],
                    ['name' => 'Telur (papan 30 biji)', 'quantity' => 8, 'unit' => 'papan', 'est_price_myr' => '108.00'],
                    ['name' => 'Sayur segar', 'quantity' => 30, 'unit' => 'kg', 'est_price_myr' => '144.00'],
                    ['name' => 'Minyak masak (5 kg)', 'quantity' => 2, 'unit' => 'botol', 'est_price_myr' => '62.00'],
                    ['name' => 'Ikan', 'quantity' => 15, 'unit' => 'kg', 'est_price_myr' => '210.00'],
                    ['name' => 'Susu tepung (2 kg)', 'quantity' => 4, 'unit' => 'tin', 'est_price_myr' => '208.00'],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [12, 8, 9, 6], 'updates' => [
                'Terima kasih kepada semua yang telah menderma. Tempahan untuk minggu pertama sudah disahkan dengan pemborong kami.',
            ]],
        ],
        [
            'org' => 'kasih',
            'cover' => 'uniform.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Pakaian seragam dan buku sekolah untuk sesi 2027',
                'category' => 'education',
                'description' => "Apabila sekolah dibuka pada bulan Januari, 34 orang anak kami memerlukan pakaian seragam, kasut dan buku latihan baharu. Kebanyakan mereka sudah tidak muat pakaian tahun lalu, dan senarai buku dari sekolah masing-masing baru sahaja diterima.\n\nKami sudah mendapat sebut harga dari kedai pakaian seragam di Ipoh dan kedai buku berhampiran SK Cator Avenue. Wang dilepaskan dalam tiga peringkat, dan setiap peringkat memerlukan resit sebelum peringkat seterusnya dibayar.",
                'goal_myr' => '6000.00',
                'duration_days' => 30,
                'stages' => [
                    ['title' => 'Pakaian seragam untuk 34 kanak-kanak', 'description' => 'Dua pasang baju, seluar atau baju kurung sekolah setiap seorang', 'amount_myr' => '2800.00', 'after_deadline_days' => 7],
                    ['title' => 'Kasut dan stokin sekolah', 'description' => 'Sepasang kasut kanvas putih dan tiga pasang stokin setiap seorang', 'amount_myr' => '1200.00', 'after_deadline_days' => 14],
                    ['title' => 'Buku latihan dan alat tulis', 'description' => 'Buku latihan mengikut senarai sekolah, pensel, pembaris dan beg', 'amount_myr' => '2000.00', 'after_deadline_days' => 21],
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
                'title' => 'Baiki bumbung bocor asrama lelaki',
                'category' => 'facilities_maintenance',
                'description' => "Bumbung zink asrama lelaki sudah berusia lebih 20 tahun. Ketika hujan lebat bulan November, air menitis di empat tempat, dua daripadanya betul-betul di atas katil, dan sebahagian siling sudah mula melendut.\n\nSeorang kontraktor telah memeriksa bumbung dan memberi sebut harga RM 12,000 untuk menanggalkan zink lama, memasang bumbung berpenebat baharu dan menukar siling yang rosak. Kerja dibahagikan kepada tiga peringkat supaya penderma dapat melihat setiap bahagian siap sebelum bayaran seterusnya.",
                'goal_myr' => '12000.00',
                'duration_days' => 21,
                'stages' => [
                    ['title' => 'Tanggalkan zink bumbung lama', 'description' => 'Tanggal dan buang zink berkarat serta periksa kekuda', 'amount_myr' => '3000.00', 'after_deadline_days' => 10],
                    ['title' => 'Pasang bumbung berpenebat baharu', 'description' => 'Bumbung metal deck dengan penebat dan talang baharu', 'amount_myr' => '6000.00', 'after_deadline_days' => 30],
                    ['title' => 'Siling dan cat', 'description' => 'Tukar papan siling yang rosak akibat air dan cat semula asrama', 'amount_myr' => '3000.00', 'after_deadline_days' => 45],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [30, 25, 20, 15, 10], 'release' => 1, 'proof' => 'pending', 'updates' => [
                'Sasaran sudah dicapai. Terima kasih! Kontraktor akan mula menanggalkan zink lama minggu depan.',
                ['body' => 'Bumbung lama sudah ditanggalkan dan kekuda masih dalam keadaan baik. Resit peringkat 1 sudah dihantar untuk semakan admin.', 'stage' => 0, 'images' => ['roof-2.jpg']],
            ]],
        ],
        [
            'org' => 'kasih',
            'cover' => 'baju-melayu.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Baju Raya baharu untuk 40 kanak-kanak',
                'category' => 'others',
                'description' => "Bagi kebanyakan anak kami, Hari Raya adalah satu-satunya masa dalam setahun mereka mendapat pakaian baharu. Tahun ini kami mahu setiap kanak-kanak ada sepasang baju Melayu atau baju kurung dan sepasang kasut untuk pagi Syawal.\n\nSeorang tukang jahit di Ipoh bersetuju mengukur dan menjahit pakaian untuk semua 40 orang kanak-kanak dengan harga diskaun. Kasut akan dibeli di sebuah kedai di Ipoh Parade.",
                'goal_myr' => '4000.00',
                'duration_days' => 45,
                'stages' => [
                    ['title' => 'Jahitan baju Raya untuk 40 kanak-kanak', 'description' => 'Baju Melayu dengan samping dan baju kurung, dijahit mengikut ukuran', 'amount_myr' => '2800.00', 'after_deadline_days' => 7],
                    ['title' => 'Kasut Raya', 'description' => 'Sepasang kasut untuk setiap kanak-kanak', 'amount_myr' => '1200.00', 'after_deadline_days' => 14],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [10, 8, 5, 5, 4]],
        ],
        [
            'org' => 'kasih',
            'cover' => 'gas-stove.jpg',
            'gallery' => ['wok.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Tukar dapur gas dan hud dapur yang rosak',
                'category' => 'facilities_maintenance',
                'description' => "Tukang masak kami menyediakan tiga kali makan sehari untuk 40 orang kanak-kanak dan 6 orang kakitangan menggunakan sebuah dapur gas rumah. Satu tungku sudah tidak menyala, dan tanpa hud yang berfungsi dapur dipenuhi asap setiap kali menggoreng.\n\nKami mahu menggantikannya dengan dapur gas keluli tahan karat tiga tungku bersama regulator gas yang betul, dan memasang hud dapur yang menyalurkan asap ke luar. Kerja akan dibuat oleh pemasang gas berlesen.",
                'goal_myr' => '3500.00',
                'duration_days' => 30,
                'stages' => [
                    ['title' => 'Dapur gas tiga tungku dan regulator', 'description' => 'Dapur tekanan tinggi keluli tahan karat, regulator dan hos', 'amount_myr' => '2100.00', 'after_deadline_days' => 7],
                    ['title' => 'Hud dapur dan saluran ekzos', 'description' => 'Hud keluli tahan karat dengan saluran ke dinding luar', 'amount_myr' => '1400.00', 'after_deadline_days' => 14],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [30, 15, 12, 8]],
        ],
        [
            'org' => 'harapan',
            'cover' => 'dialysis.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Pengangkutan dialisis untuk penghuni warga emas',
                'category' => 'healthcare',
                'description' => "Sembilan orang penghuni kami perlu menjalani dialisis tiga kali seminggu di sebuah pusat di Rasah. Buat masa ini kami bergantung pada kereta sukarelawan, yang menyukarkan penghuni berkerusi roda dan menyebabkan kami tersekat apabila sukarelawan tidak dapat datang.\n\nKempen ini membiayai sewaan van mesra kerusi roda selama enam bulan serta seorang pemandu separuh masa. Selepas enam bulan kami akan melaporkan setiap perjalanan yang dibuat.",
                'goal_myr' => '8500.00',
                'duration_days' => 45,
                'stages' => [
                    ['title' => 'Sewa van dan pasang tanjakan (3 bulan)', 'description' => 'Deposit, sewa tiga bulan pertama dan tanjakan kerusi roda lipat', 'amount_myr' => '5000.00', 'after_deadline_days' => 7],
                    ['title' => 'Pemandu dan minyak (6 bulan)', 'description' => 'Elaun pemandu separuh masa dan minyak untuk 78 perjalanan', 'amount_myr' => '3500.00', 'after_deadline_days' => 30],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [10, 6, 4]],
        ],
        [
            'org' => 'harapan',
            'cover' => 'wheelchair.jpg',
            'gallery' => ['walking-frame.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Kerusi roda dan alat bantu jalan untuk penghuni',
                'category' => 'healthcare',
                'description' => "Kerusi roda kami didermakan lebih sepuluh tahun lalu. Beberapa buah sudah koyak tempat duduknya dan breknya tidak lagi berfungsi, manakala penghuni yang masih boleh berjalan sedikit terpaksa berkongsi dua alat bantu jalan.\n\nKempen ini akan membeli enam kerusi roda lipat dan lima rollator, supaya setiap penghuni yang memerlukan ada alat sendiri dan boleh bergerak di sekitar pusat dengan selamat.",
                'goal_myr' => '4200.00',
                'duration_days' => 30,
                'stages' => [
                    ['title' => 'Enam kerusi roda lipat', 'description' => 'Kerusi roda ringan dengan brek tangan dan tempat kaki boleh tanggal', 'amount_myr' => '2700.00', 'after_deadline_days' => 7],
                    ['title' => 'Lima rollator dan alat bantu jalan', 'description' => 'Rollator bertempat duduk dengan brek tangan', 'amount_myr' => '1500.00', 'after_deadline_days' => 14],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [25, 20, 15, 10, 5]],
        ],
        [
            'org' => 'harapan',
            'cover' => 'flood.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Kit bantuan banjir untuk keluarga di Kelantan',
                'category' => 'emergency',
                'description' => "Keluarga di Pasir Mas dan Rantau Panjang kehilangan makanan, tilam dan barang sekolah dalam banjir bulan ini. Pusat rakan kami di Kota Bharu mempunyai senarai 150 keluarga yang sudah pulang ke rumah tetapi tiada apa-apa untuk memulakan semula hidup.\n\nSetiap kit mengandungi beras, makanan kering, tilam, selimut, barang kebersihan dan beg sekolah untuk setiap anak. Kit akan dibungkus di Seremban dan dihantar dalam dua perjalanan.",
                'goal_myr' => '15000.00',
                'duration_days' => 14,
                'stages' => [
                    ['title' => '75 kit pertama', 'description' => 'Beli, bungkus dan hantar kit ke Pasir Mas', 'amount_myr' => '7500.00', 'after_deadline_days' => 5],
                    ['title' => '75 kit kedua', 'description' => 'Beli, bungkus dan hantar kit ke Rantau Panjang', 'amount_myr' => '7500.00', 'after_deadline_days' => 12],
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
                'title' => 'Sarapan mingguan untuk penghuni dan warga emas harian',
                'category' => 'food_daily_needs',
                'description' => "Selain 55 orang penghuni, kira-kira 20 orang warga emas dari kawasan sekitar menghabiskan masa siang di pusat kami sementara keluarga mereka bekerja. Sarapan adalah hidangan yang paling kerap terpaksa kami kurangkan.\n\nKempen ini menyediakan sarapan ringkas dan lembut selama lapan minggu: bubur, roti, telur, oat dan minuman panas, dipilih atas nasihat jururawat yang melawat.",
                'weekly_amount_myr' => '650.00',
                'weeks_count' => 8,
                'items' => [
                    ['name' => 'Roti (buku)', 'quantity' => 40, 'unit' => 'buku', 'est_price_myr' => '168.00'],
                    ['name' => 'Telur (papan 30 biji)', 'quantity' => 6, 'unit' => 'papan', 'est_price_myr' => '81.00'],
                    ['name' => 'Oat (1 kg)', 'quantity' => 10, 'unit' => 'paket', 'est_price_myr' => '129.00'],
                    ['name' => 'Beras untuk bubur (10 kg)', 'quantity' => 2, 'unit' => 'beg', 'est_price_myr' => '76.00'],
                    ['name' => 'Susu rendah lemak (1 L)', 'quantity' => 26, 'unit' => 'kotak', 'est_price_myr' => '196.00'],
                ],
            ],
            'scenario' => ['status' => 'draft'],
        ],
        [
            'org' => 'harapan',
            'cover' => 'gate.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Bina semula pagar dan pintu pagar hadapan pusat',
                'category' => 'facilities_maintenance',
                'description' => "Sebatang pokok tumbang ketika ribut dan merosakkan sebahagian pagar hadapan kami, dan pintu pagar gelongsor tidak lagi boleh ditutup dengan betul. Sebahagian penghuni kami menghidap demensia dan boleh merayau keluar, jadi pagar yang selamat sangat penting untuk keselamatan mereka.\n\nKami merancang untuk membina semula 30 meter pagar dan menggantikan pintu pagar dengan pintu pagar gelongsor bermotor.",
                'goal_myr' => '7000.00',
                'duration_days' => 30,
                'stages' => [
                    ['title' => 'Bina semula 30 meter pagar', 'description' => 'Tapak bata dan jeriji besi', 'amount_myr' => '4000.00', 'after_deadline_days' => 14],
                    ['title' => 'Pintu pagar gelongsor bermotor', 'description' => 'Pintu pagar besi dengan motor dan alat kawalan jauh', 'amount_myr' => '3000.00', 'after_deadline_days' => 30],
                ],
            ],
            'scenario' => ['status' => 'rejected', 'reason' => 'Sebut harga kontraktor tidak dilampirkan dan gambar tidak menunjukkan bahagian pagar yang rosak. Sila muat naik sebut harga yang ditandatangani dan gambar kerosakan, kemudian hantar semula.'],
        ],
        [
            'org' => 'harapan',
            'cover' => 'market.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'weekly',
                'title' => 'Barang basah mingguan untuk 55 penghuni warga emas',
                'category' => 'food_daily_needs',
                'description' => "Penghuni kami memerlukan makanan segar yang lembut, rendah garam dan rendah gula, dan sayur, buah serta ikan segar merupakan sebahagian besar bil makanan kami. Harga di pasar basah Seremban terus meningkat sepanjang tahun ini.\n\nKempen ini menampung barang basah selama lapan minggu. Wang setiap minggu dilepaskan pada hari Isnin dan dibelanjakan di pasar pada pagi yang sama. Resit dimuat naik setiap minggu.",
                'weekly_amount_myr' => '900.00',
                'weeks_count' => 8,
                'items' => [
                    ['name' => 'Sayur segar', 'quantity' => 40, 'unit' => 'kg', 'est_price_myr' => '192.00'],
                    ['name' => 'Buah-buahan segar', 'quantity' => 30, 'unit' => 'kg', 'est_price_myr' => '180.00'],
                    ['name' => 'Ikan', 'quantity' => 15, 'unit' => 'kg', 'est_price_myr' => '210.00'],
                    ['name' => 'Ayam', 'quantity' => 20, 'unit' => 'kg', 'est_price_myr' => '192.00'],
                    ['name' => 'Tauhu dan tempe', 'quantity' => 30, 'unit' => 'paket', 'est_price_myr' => '66.00'],
                    ['name' => 'Biskut rendah gula', 'quantity' => 10, 'unit' => 'paket', 'est_price_myr' => '60.00'],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [15, 10, 8, 7, 5]],
        ],
        [
            'org' => 'sejahtera',
            'cover' => 'computer.jpg',
            'gallery' => ['computer-2.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Naik taraf makmal komputer untuk kerja rumah dan kelas dalam talian',
                'category' => 'education',
                'description' => "Anak-anak kami berkongsi empat komputer meja lama, dan dua daripadanya sudah tidak boleh dihidupkan. Dengan lebih banyak kerja rumah dan ulang kaji SPM dibuat secara dalam talian, pelajar yang lebih besar terpaksa beratur hingga lewat malam.\n\nKami mahu menukar bilik belajar menjadi makmal komputer kecil: 12 komputer terpakai yang dibaik pulih, meja dan kerusi yang sesuai, pendawaian yang selamat dan talian internet gentian optik. Setiap peringkat hanya dibayar selepas peringkat sebelumnya siap dan ada resit.",
                'goal_myr' => '20000.00',
                'duration_days' => 60,
                'stages' => [
                    ['title' => 'Pendawaian dan talian internet', 'description' => 'Juruelektrik menambah soket dan sambungan gentian optik', 'amount_myr' => '3500.00', 'after_deadline_days' => 7],
                    ['title' => '12 komputer baik pulih', 'description' => 'Komputer meja bersama monitor dengan waranti dua tahun', 'amount_myr' => '10800.00', 'after_deadline_days' => 21],
                    ['title' => 'Meja dan kerusi', 'description' => 'Dua belas meja dan kerusi belajar', 'amount_myr' => '3900.00', 'after_deadline_days' => 30],
                    ['title' => 'Pencetak dan perisian', 'description' => 'Pencetak laser, kertas dan perisian pejabat untuk setahun', 'amount_myr' => '1800.00', 'after_deadline_days' => 40],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [25, 20, 15, 12, 8, 5], 'updates' => [
                'Kita hampir sampai! Juruelektrik sudah datang dan mengesahkan pelan pendawaian.',
            ]],
        ],
        [
            'org' => 'sejahtera',
            'cover' => 'classroom.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'project',
                'title' => 'Kelas tuisyen SPM untuk 12 pelajar Tingkatan 5',
                'category' => 'education',
                'description' => "Dua belas remaja kami akan menduduki SPM tahun depan. Kebanyakan mereka lemah dalam Matematik, Sains dan Bahasa Inggeris, dan tiada seorang pun mampu menghadiri tuisyen seperti rakan sekelas mereka.\n\nSebuah pusat tuisyen di Kuantan bersetuju mengadakan kelas malam untuk kesemua dua belas pelajar pada harga diskaun, tiga malam seminggu sepanjang tahun. Wang dilepaskan mengikut penggal, dan senarai kehadiran serta resit setiap penggal dimuat naik sebagai bukti.",
                'goal_myr' => '7200.00',
                'duration_days' => 60,
                'stages' => [
                    ['title' => 'Kelas Penggal 1 (Januari hingga April)', 'description' => 'Matematik, Sains dan Bahasa Inggeris, tiga malam seminggu', 'amount_myr' => '2400.00', 'after_deadline_days' => 7],
                    ['title' => 'Kelas Penggal 2 (Mei hingga Ogos)', 'description' => 'Kelas diteruskan, bersama bengkel peperiksaan percubaan', 'amount_myr' => '2400.00', 'after_deadline_days' => 120],
                    ['title' => 'Kelas Penggal 3 dan kertas peperiksaan', 'description' => 'Kelas ulang kaji akhir dan kertas soalan SPM tahun lepas', 'amount_myr' => '2400.00', 'after_deadline_days' => 230],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [15, 10, 10, 6, 4], 'release' => 1, 'proof' => 'recorded', 'updates' => [
                ['body' => 'Sumbangan sudah menampung Penggal 1, jadi milestone pertama dilepaskan lebih awal dan kelas bermula minggu ini. Kesemua dua belas pelajar hadir pada tiga malam pertama.', 'stage' => 0, 'images' => ['classroom.jpg']],
            ]],
        ],
        [
            'org' => 'sejahtera',
            'cover' => 'water-tanks.jpg',
            'gallery' => ['water-tank-delivery.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Tangki simpanan air dan penapis untuk rumah anak yatim',
                'category' => 'facilities_maintenance',
                'description' => "Kawasan kami di Kuantan kerap mengalami gangguan bekalan air, kadangkala sehingga dua atau tiga hari, dan air paip menjadi keruh selepas hujan lebat. Dengan 32 orang kanak-kanak, kehabisan air bermakna tidak boleh memasak, mandi atau membasuh.\n\nKami mahu memasang dua tangki simpanan 5,000 liter di atas rangka besi dan penapis tiga peringkat di saluran masuk utama, supaya rumah sentiasa ada simpanan air bersih untuk dua hari.",
                'goal_myr' => '6800.00',
                'duration_days' => 30,
                'stages' => [
                    ['title' => 'Dua tangki 5,000 liter dan rangka besi', 'description' => 'Tangki polietilena, rangka besi dan tapak konkrit', 'amount_myr' => '4200.00', 'after_deadline_days' => 10],
                    ['title' => 'Sistem penapis dan paip', 'description' => 'Penapis tiga peringkat, pam dan paip baharu', 'amount_myr' => '2600.00', 'after_deadline_days' => 21],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [22, 18, 15, 10, 5]],
        ],
        [
            'org' => 'sejahtera',
            'cover' => 'library.jpg',
            'gallery' => ['library-2.jpg'],
            'plan' => [
                'type' => 'project',
                'title' => 'Sudut bacaan dan 300 buah buku untuk kanak-kanak',
                'category' => 'education',
                'description' => "Tahap bacaan anak-anak kami jauh di bawah tahap sekolah mereka, dan satu-satunya buku di rumah ini ialah buku teks lama. Guru di SK Beserah memberitahu kami bahawa waktu membaca setiap hari akan membantu lebih daripada apa-apa.\n\nKami mahu menjadikan satu hujung dewan belajar sebagai sudut bacaan dengan rak, meja rendah dan kusyen lantai, serta mengisinya dengan 300 buah buku cerita dan buku rujukan dalam Bahasa Melayu dan Bahasa Inggeris yang dipilih bersama pustakawan sekolah.",
                'goal_myr' => '3800.00',
                'duration_days' => 30,
                'stages' => [
                    ['title' => 'Rak, meja dan sudut bacaan', 'description' => 'Rak buku, meja rendah, kusyen lantai dan permaidani', 'amount_myr' => '1900.00', 'after_deadline_days' => 7],
                    ['title' => '300 buah buku Bahasa Melayu dan Bahasa Inggeris', 'description' => 'Buku cerita, komik dan buku rujukan untuk umur 7 hingga 17 tahun', 'amount_myr' => '1900.00', 'after_deadline_days' => 14],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [12, 8, 5]],
        ],
        [
            'org' => 'sejahtera',
            'cover' => 'fruit.jpg',
            'gallery' => [],
            'plan' => [
                'type' => 'weekly',
                'title' => 'Susu segar dan buah-buahan untuk 32 kanak-kanak setiap minggu',
                'category' => 'food_daily_needs',
                'description' => "Jururawat sekolah mendapati beberapa orang anak kami yang lebih kecil kekurangan berat badan. Nasi dan makanan kering mengenyangkan, tetapi kami jarang mampu membeli susu segar dan buah-buahan.\n\nKempen ini memberi setiap kanak-kanak segelas susu segar setiap pagi dan sebiji buah ketika makan tengah hari selama sepuluh minggu. Wang setiap minggu dilepaskan pada hari Isnin dan dibelanjakan di pasar borong Kuantan.",
                'weekly_amount_myr' => '420.00',
                'weeks_count' => 10,
                'items' => [
                    ['name' => 'Susu segar (1 L)', 'quantity' => 32, 'unit' => 'kotak', 'est_price_myr' => '224.00'],
                    ['name' => 'Pisang', 'quantity' => 12, 'unit' => 'kg', 'est_price_myr' => '72.00'],
                    ['name' => 'Epal dan oren', 'quantity' => 10, 'unit' => 'kg', 'est_price_myr' => '80.00'],
                    ['name' => 'Betik', 'quantity' => 8, 'unit' => 'biji', 'est_price_myr' => '44.00'],
                ],
            ],
            'scenario' => ['status' => 'live', 'donations' => [10, 8, 7, 5, 5, 4]],
        ],
    ];
}
